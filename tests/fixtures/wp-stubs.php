<?php
// Just enough WordPress to run elementor-lib.php: post meta in memory, with the
// unslashing that update_post_meta() does.
$GLOBALS['meta'] = [];

function wp_json_encode( $value, $flags = 0 ) {
	return json_encode( $value, $flags );
}
function wp_mkdir_p( $dir ) {
	return is_dir( $dir ) || mkdir( $dir, 0777, true );
}
function wp_slash( $value ) {
	return is_array( $value ) ? array_map( 'wp_slash', $value ) : ( is_string( $value ) ? addslashes( $value ) : $value );
}
function wp_unslash( $value ) {
	return is_array( $value ) ? array_map( 'wp_unslash', $value ) : ( is_string( $value ) ? stripslashes( $value ) : $value );
}
function get_post_meta( $id, $key, $single ) {
	return $GLOBALS['meta'][ $id ][ $key ] ?? '';
}
function update_post_meta( $id, $key, $value ) {
	$GLOBALS['meta'][ $id ][ $key ] = wp_unslash( $value );
}
class WP_CLI {
	public static function error( $message ) {
		throw new Exception( $message );
	}
}
