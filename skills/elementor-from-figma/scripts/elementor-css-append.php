<?php
// wp eval-file elementor-css-append.php <post_id> <marker> <css-file>
// Appends <css-file> to the page's custom_css, wrapped in /* <marker> */.
// Skips if the marker is already there. Lists legacy markers and @media
// blocks first: a colliding marker or an old mobile rule is the usual reason
// "my CSS doesn't apply". Appending LAST lets your block win on equal specificity.
require __DIR__ . '/elementor-lib.php';

[ $id, $marker, $file ] = $args + [ 0, '', '' ];
$id = (int) $id;
if ( ! $id || ! $marker || ! is_readable( $file ) ) {
	WP_CLI::error( 'usage: elementor-css-append.php <post_id> <marker> <css-file>' );
}
$settings = efw_get_settings( $id );
$css      = (string) ( $settings['custom_css'] ?? '' );

preg_match_all( '#/\*\s*([^*]{1,60}?)\s*[:*]#', $css, $m );
WP_CLI::log( 'existing markers: ' . ( $m[1] ? implode( ' | ', array_unique( $m[1] ) ) : 'none' ) );
WP_CLI::log( 'existing @media blocks: ' . substr_count( $css, '@media' ) );

// Exact marker only: a prefix match ("contact" vs "contact-btn") would skip silently.
if ( preg_match( '#/\*\s*' . preg_quote( $marker, '#' ) . '\s*(:|\*/)#', $css ) ) {
	WP_CLI::warning( "marker '$marker' already present — skipped. Use a new marker or edit the block." );
	return;
}
$settings['custom_css'] = rtrim( $css ) . "\n\n/* $marker */\n" . trim( (string) file_get_contents( $file ) ) . "\n/* /$marker */\n";
WP_CLI::log( 'backup: ' . efw_save_settings( $id, $settings ) );
if ( ! defined( 'ELEMENTOR_PRO_VERSION' ) ) {
	WP_CLI::warning( 'Elementor Pro is not active: the page ignores custom_css. Put the rules in a <style> tag inside an HTML widget.' );
}
WP_CLI::success( 'appended; purged: ' . implode( ', ', efw_flush() ) );
