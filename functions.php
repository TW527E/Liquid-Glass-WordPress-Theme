<?php
/**
 * Liquid Glass WordPress Theme — modular core loader.
 */

if (!defined('ABSPATH')) {
	exit;
}

// Read from style.css so the constant can never drift from the released version.
define('LIQUID_GLASS_VERSION', (string) wp_get_theme(get_template())->get('Version'));

$liquid_glass_modules = array(
	'inc/options.php',
	'inc/setup.php',
	'inc/assets.php',
	'inc/background.php',
	'inc/shuoshuo.php',
	'inc/post-meta.php',
	'inc/shortcodes.php',
	'inc/article-extras.php',
	'inc/comments-extras.php',
	'inc/private-comments.php',
	'inc/legacy-blocks.php',
	'inc/settings.php',
	'inc/onboarding.php',
);

foreach ($liquid_glass_modules as $module) {
	$path = get_template_directory() . '/' . $module;
	if (file_exists($path)) {
		require_once $path;
	}
}
