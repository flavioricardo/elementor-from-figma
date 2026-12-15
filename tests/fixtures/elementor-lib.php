<?php
// php elementor-lib.php <path to elementor-lib.php>: runs the cases and prints JSON.
require __DIR__ . '/wp-stubs.php';
require $argv[1];

/** Runs a bundled script the way `wp eval-file` does. Returns its output and error. */
function run_script( string $name, array $args ): string {
	$GLOBALS['output'] = [];
	$error             = failure( function () use ( $name, $args ) {
		require dirname( $GLOBALS['argv'][1] ) . "/$name";
	} );
	return implode( "\n", [ ...$GLOBALS['output'], "error: $error" ] );
}

const OLD_PAGE = '[{"id":"hero01","settings":{"title":"Old \"quoted\""}}]';
const OLD_CSS  = [ 'custom_css' => '.icon::before{content:"\f101"}' ];

function reset_page() {
	$GLOBALS['meta'] = [ 42 => [ '_elementor_data' => OLD_PAGE, '_elementor_page_settings' => OLD_CSS ] ];
}
function failure( callable $run ) {
	try {
		$run();
		return null;
	} catch ( Throwable $error ) {
		return $error->getMessage();
	}
}
function backup_file( array $dump ) {
	$file = getenv( 'EFW_BACKUP_DIR' ) . '/given-' . md5( json_encode( $dump ) ) . '.json';
	file_put_contents( $file, json_encode( $dump ) );
	return $file;
}
$out = [];

reset_page();
$first  = efw_save_data( 42, [ [ 'id' => 'hero01', 'settings' => [ 'title' => 'New' ] ] ] );
$second = efw_save_settings( 42, [] );
$out['different_files'] = $first !== $second;
efw_restore( $first );
$out['restored'] = $GLOBALS['meta'][42] === [ '_elementor_data' => OLD_PAGE, '_elementor_page_settings' => OLD_CSS ];

reset_page();
$old = efw_backup( 42 );
$new = [ [ 'id' => 'hero01', 'settings' => [ 'title' => 'Later work' ] ] ];
$GLOBALS['meta'][42]['_elementor_data'] = json_encode( $new );
$before = glob( getenv( 'EFW_BACKUP_DIR' ) . '/elementor-42-*.json' );
efw_restore( $old );
$added = array_values( array_diff( glob( getenv( 'EFW_BACKUP_DIR' ) . '/elementor-42-*.json' ), $before ) );
$out['restore_saved_later_work'] = 1 === count( $added ) && str_contains( file_get_contents( $added[0] ), 'Later work' );

$bad = [
	'no data'      => [ 'post_id' => 42 ],
	'no settings'  => [ 'post_id' => 42, '_elementor_data' => OLD_PAGE ],
	'broken data'  => [ 'post_id' => 42, '_elementor_data' => '[{"id":', '_elementor_page_settings' => [] ],
];
foreach ( $bad as $name => $dump ) {
	reset_page();
	$out['refused'][ $name ] = (bool) failure( fn() => efw_restore( backup_file( $dump ) ) )
		&& OLD_PAGE === $GLOBALS['meta'][42]['_elementor_data'] && OLD_CSS === $GLOBALS['meta'][42]['_elementor_page_settings'];
}

// A page that had no Elementor data yet goes back to having none.
$GLOBALS['meta'] = [];
$empty = efw_save_data( 7, [ [ 'id' => 'a' ] ] );
efw_restore( $empty );
$out['back_to_empty'] = '' === get_post_meta( 7, '_elementor_data', true );

// A post id that does not exist, and a post that Elementor never edited.
$GLOBALS['meta'] = [];
$css             = getenv( 'EFW_BACKUP_DIR' ) . '/rules.css';
file_put_contents( $css, '.a{color:red}' );
$wrong = run_script( 'elementor-backup.php', [ '999' ] ) . run_script( 'elementor-css-append.php', [ '999', 'fix', $css ] );

$out['wrong_id_refused'] = 2 === substr_count( $wrong, 'error: post 999 does not exist' ) && ! str_contains( $wrong, 'success' );
$out['wrong_id_clean']   = [] === $GLOBALS['meta'] && [] === glob( getenv( 'EFW_BACKUP_DIR' ) . '/elementor-999-*' );
$out['no_elementor_data_warns'] = str_contains( run_script( 'elementor-backup.php', [ '7' ] ), 'warning: post 7 has no Elementor data' );

reset_page();
$out['free_elementor_warns'] = str_contains( run_script( 'elementor-css-append.php', [ '42', 'fix', $css ] ), 'warning: Elementor Pro is not active' );
define( 'ELEMENTOR_PRO_VERSION', '4.0' );
reset_page();
$pro                    = run_script( 'elementor-css-append.php', [ '42', 'fix', $css ] );
$out['pro_is_appended'] = ! str_contains( $pro, 'warning' ) && str_contains( $pro, 'success: appended' )
	&& str_contains( $GLOBALS['meta'][42]['_elementor_page_settings']['custom_css'], '.a{color:red}' );

echo json_encode( $out );
