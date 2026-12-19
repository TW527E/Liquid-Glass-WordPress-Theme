<?php
/**
 * Single shuoshuo entry template.
 */

if (!defined('ABSPATH')) {
	exit;
}

get_header();

while (have_posts()) :
	the_post();
	// A moment has no visible title; give the page its one heading for screen readers.
	echo '<h1 class="lg-sr-only">' . esc_html(get_the_title()) . '</h1>';
	get_template_part('template-parts/shuoshuo-card');
	if (comments_open() || get_comments_number() > 0) {
		comments_template();
	}
endwhile;

get_footer();
