<?php
// wp eval-file elementor-tree.php <post_id>
// Compact outline of the page instead of the raw JSON: one line per element
// with id, type, linked globals (__globals__) and CSS classes/ids.
require __DIR__ . '/elementor-lib.php';

$id = (int) ( $args[0] ?? 0 ) ?: WP_CLI::error( 'usage: elementor-tree.php <post_id>' );

$walk = function ( array $els, int $depth ) use ( &$walk ) {
	foreach ( $els as $el ) {
		$s    = $el['settings'] ?? [];
		$type = $el['widgetType'] ?? $el['elType'] ?? '?';
		$bits = [];
		if ( ! empty( $s['__globals__'] ) ) {
			$bits[] = 'globals{' . implode( ',', array_keys( array_filter( $s['__globals__'] ) ) ) . '}';
		}
		foreach ( [ '_element_id' => '#', 'css_id' => '#', '_css_classes' => '.', 'css_classes' => '.' ] as $k => $p ) {
			if ( ! empty( $s[ $k ] ) ) {
				$bits[] = $p . $s[ $k ];
			}
		}
		if ( ! empty( $s['custom_css'] ) ) {
			$bits[] = 'custom_css:' . strlen( $s['custom_css'] ) . 'b';
		}
		WP_CLI::log( str_repeat( '  ', $depth ) . "{$el['id']} $type " . implode( ' ', $bits ) );
		$walk( $el['elements'] ?? [], $depth + 1 );
	}
};
$walk( efw_get_data( $id ), 0 );
$css = efw_get_settings( $id )['custom_css'] ?? '';
WP_CLI::log( 'page custom_css: ' . strlen( $css ) . ' bytes' );
