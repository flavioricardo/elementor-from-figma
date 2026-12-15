<?php
// wp eval-file elementor-backup.php <post_id> [<post_id>...]
// wp eval-file elementor-backup.php restore <backup.json>
require __DIR__ . '/elementor-lib.php';

if ( ( $args[0] ?? '' ) === 'restore' ) {
	$id = efw_restore( $args[1] ?? WP_CLI::error( 'usage: restore <backup.json>' ) );
	WP_CLI::success( "restored post $id — now run elementor-flush.php" );
	return;
}
if ( ! $args ) {
	WP_CLI::error( 'usage: elementor-backup.php <post_id>... | restore <file>' );
}
foreach ( $args as $id ) {
	WP_CLI::log( efw_backup( (int) $id ) );
	if ( ! get_post_meta( (int) $id, '_elementor_data', true ) ) {
		WP_CLI::warning( "post $id has no Elementor data" );
	}
}
