<?php
// php elementor-lib.php <path to elementor-lib.php>: runs the cases and prints JSON.
require __DIR__ . '/wp-stubs.php';
require $argv[1];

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

echo json_encode( $out );
