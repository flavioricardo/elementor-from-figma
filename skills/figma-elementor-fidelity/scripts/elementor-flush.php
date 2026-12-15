<?php
// wp eval-file elementor-flush.php
// Run after EVERY write, then warm with CLEAN URLs: scripts/warm.sh <url>...
require __DIR__ . '/elementor-lib.php';
WP_CLI::success( 'purged: ' . implode( ', ', efw_flush() ) );
