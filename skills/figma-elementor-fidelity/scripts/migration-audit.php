<?php
// wp eval-file migration-audit.php <old-host>   e.g. mysite.local
// Finds what a naive search-replace misses before migrating a clone:
// the old host inside Elementor data/settings (html widgets, custom_css url()),
// mu-plugins that must travel separately, admin/app-password users to demote,
// and the "discourage search engines" setting left on from staging.
$host = $args[0] ?? WP_CLI::error( 'usage: migration-audit.php <old-host>' );
global $wpdb;

$like = '%' . $wpdb->esc_like( $host ) . '%';
$rows = $wpdb->get_results( $wpdb->prepare(
	"SELECT m.post_id, m.meta_key FROM {$wpdb->postmeta} m JOIN {$wpdb->posts} p ON p.ID = m.post_id
	 WHERE p.post_type <> 'revision' AND m.meta_key IN ('_elementor_data','_elementor_page_settings') AND m.meta_value LIKE %s", $like ) );
$posts = $wpdb->get_col( $wpdb->prepare( "SELECT ID FROM {$wpdb->posts} WHERE post_content LIKE %s AND post_status <> 'inherit'", $like ) );
$opts  = $wpdb->get_col( $wpdb->prepare( "SELECT option_name FROM {$wpdb->options} WHERE option_value LIKE %s", $like ) );

WP_CLI::log( "== '$host' in Elementor meta: " . count( $rows ) );
foreach ( $rows as $r ) {
	WP_CLI::log( "  post {$r->post_id} ({$r->meta_key}) " . get_the_title( $r->post_id ) );
}
WP_CLI::log( "== in post_content: " . ( $posts ? implode( ',', $posts ) : 'none' ) );
WP_CLI::log( "== in options (siteurl/home expected): " . ( $opts ? implode( ',', $opts ) : 'none' ) );

WP_CLI::log( '0' === (string) get_option( 'blog_public' )
	? '== search engines: DISCOURAGED (Settings > Reading)'
	: '== search engines: allowed' );

WP_CLI::log( '== mu-plugins (not in the theme — copy by hand):' );
foreach ( glob( WPMU_PLUGIN_DIR . '/*.php' ) ?: [] as $f ) {
	WP_CLI::log( '  ' . basename( $f ) );
}
WP_CLI::log( '== administrators / users with application passwords (demote or delete the MCP user):' );
foreach ( get_users() as $u ) {
	$apps = class_exists( 'WP_Application_Passwords' ) ? count( WP_Application_Passwords::get_user_application_passwords( $u->ID ) ) : 0;
	if ( in_array( 'administrator', $u->roles, true ) || $apps ) {
		WP_CLI::log( sprintf( '  %s [%s] app-passwords:%d', $u->user_login, implode( ',', $u->roles ), $apps ) );
	}
}
