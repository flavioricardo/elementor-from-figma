<?php
/**
 * Helpers for editing Elementor pages through `wp eval-file`.
 *
 * In your own eval-file: require __DIR__ . '/elementor-lib.php';
 * (WP-CLI rewrites __DIR__ to the file's real directory.)
 *
 *   $data = efw_get_data( 42 );
 *   $el   = &efw_find_or_fail( $data, 'hero01' );
 *   $el['settings']['title'] = 'New';
 *   efw_save_data( 42, $data );   // backs up first, writes with wp_slash, reads back
 *   efw_flush();                  // Elementor CSS + every page cache found
 *
 * Backups go to EFW_BACKUP_DIR (env) or <site>/app/efw-backups — outside the
 * web root on LocalWP, so they are not served.
 */

if ( ! function_exists( 'efw_backup' ) ) :

function efw_backup_dir(): string {
	$dir = getenv( 'EFW_BACKUP_DIR' );
	if ( ! $dir ) {
		// Outside the web root only on LocalWP's app/public layout; elsewhere the
		// parent of ABSPATH may be public, so require an explicit location.
		if ( 'local' !== wp_get_environment_type() ) {
			WP_CLI::error( 'set EFW_BACKUP_DIR to a non-public directory on non-local sites' );
		}
		$dir = dirname( untrailingslashit( ABSPATH ) ) . '/efw-backups';
	}
	wp_mkdir_p( $dir );
	return $dir;
}

/** Dumps both Elementor metas of a post to a dated JSON file. Returns the path. */
function efw_backup( int $id ): string {
	$file = sprintf( '%s/elementor-%d-%s.json', efw_backup_dir(), $id, gmdate( 'Ymd-His' ) );
	$dump = [
		'post_id'                  => $id,
		'date'                     => gmdate( 'c' ),
		'_elementor_data'          => get_post_meta( $id, '_elementor_data', true ),
		'_elementor_page_settings' => get_post_meta( $id, '_elementor_page_settings', true ),
	];
	if ( false === file_put_contents( $file, wp_json_encode( $dump, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) ) ) {
		WP_CLI::error( "backup failed: $file" );
	}
	return $file;
}

/** Restores a backup written by efw_backup(). */
function efw_restore( string $file ): int {
	$dump = json_decode( (string) file_get_contents( $file ), true );
	if ( ! is_array( $dump ) || empty( $dump['post_id'] ) ) {
		WP_CLI::error( "not an efw backup: $file" );
	}
	$id = (int) $dump['post_id'];
	update_post_meta( $id, '_elementor_data', wp_slash( $dump['_elementor_data'] ) );
	update_post_meta( $id, '_elementor_page_settings', wp_slash( $dump['_elementor_page_settings'] ?: [] ) );
	return $id;
}

function efw_get_data( int $id ): array {
	$raw  = get_post_meta( $id, '_elementor_data', true );
	$data = is_array( $raw ) ? $raw : json_decode( (string) $raw, true );
	if ( ! is_array( $data ) ) {
		WP_CLI::error( "post $id has no valid _elementor_data" );
	}
	return $data;
}

/** Backs up, writes (wp_slash is mandatory: without it the JSON loses its backslashes), reads back. */
function efw_save_data( int $id, array $data ): string {
	$backup = efw_backup( $id );
	$json   = wp_json_encode( $data );
	update_post_meta( $id, '_elementor_data', wp_slash( $json ) );
	if ( get_post_meta( $id, '_elementor_data', true ) !== $json ) {
		WP_CLI::error( "read-back mismatch on post $id — restore with: efw_restore('$backup')" );
	}
	return $backup;
}

/** Reference to the element with this Elementor id, or an empty array. Prefer efw_find_or_fail. */
function &efw_find( array &$elements, string $el_id ): array {
	foreach ( $elements as &$el ) {
		if ( ( $el['id'] ?? null ) === $el_id ) {
			return $el;
		}
		if ( ! empty( $el['elements'] ) ) {
			$found = &efw_find( $el['elements'], $el_id );
			if ( $found ) {
				return $found;
			}
		}
	}
	$none = [];
	return $none;
}

/** Like efw_find, but a missing id stops the script instead of silently editing nothing. */
function &efw_find_or_fail( array &$elements, string $el_id ): array {
	$el = &efw_find( $elements, $el_id );
	if ( ! $el ) {
		WP_CLI::error( "element '$el_id' not found" );
	}
	return $el;
}

function efw_get_settings( int $id ): array {
	$s = get_post_meta( $id, '_elementor_page_settings', true );
	return is_array( $s ) ? $s : [];
}

function efw_save_settings( int $id, array $settings ): string {
	$backup = efw_backup( $id );
	// update_post_meta unslashes: without wp_slash, custom_css loses its
	// backslashes (content:"\f101" icon rules break).
	update_post_meta( $id, '_elementor_page_settings', wp_slash( $settings ) );
	return $backup;
}

/**
 * Full cache cycle minus the warm-up: Elementor CSS (meta + files) for ALL
 * posts, element cache, object cache, and every page-cache plugin detected.
 * Warm afterwards with CLEAN URLs (scripts/warm.sh). Returns what was purged.
 */
function efw_flush(): array {
	$done = [];
	delete_post_meta_by_key( '_elementor_css' );
	delete_post_meta_by_key( '_elementor_element_cache' );
	if ( class_exists( '\Elementor\Plugin' ) ) {
		\Elementor\Plugin::$instance->files_manager->clear_cache();
		$done[] = 'elementor-css';
	}
	// name => [ is the plugin active?, purge everything ]
	$purgers = [
		'breeze'         => [ fn() => has_action( 'breeze_clear_all_cache' ), fn() => do_action( 'breeze_clear_all_cache' ) ],
		'wp-optimize'    => [ fn() => function_exists( 'wpo_cache_flush' ), fn() => wpo_cache_flush() ],
		'wp-rocket'      => [ fn() => function_exists( 'rocket_clean_domain' ), fn() => rocket_clean_domain() ],
		'litespeed'      => [ fn() => has_action( 'litespeed_purge_all' ), fn() => do_action( 'litespeed_purge_all' ) ],
		'w3tc'           => [ fn() => function_exists( 'w3tc_flush_all' ), fn() => w3tc_flush_all() ],
		'wp-super-cache' => [ fn() => function_exists( 'wp_cache_clear_cache' ), fn() => wp_cache_clear_cache() ],
		'siteground'     => [ fn() => function_exists( 'sg_cachepress_purge_cache' ), fn() => sg_cachepress_purge_cache() ],
		'wp-fastest'     => [ fn() => has_action( 'wpfc_clear_all_cache' ), fn() => do_action( 'wpfc_clear_all_cache', true ) ],
		'autoptimize'    => [ fn() => class_exists( 'autoptimizeCache' ), fn() => autoptimizeCache::clearall() ],
	];
	foreach ( $purgers as $name => [ $active, $purge ] ) {
		if ( $active() ) {
			$purge();
			$done[] = $name;
		}
	}
	wp_cache_flush();
	$done[] = 'object-cache';
	return $done;
}

endif;
