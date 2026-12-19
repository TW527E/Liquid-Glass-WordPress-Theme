<?php
/**
 * Article extras: series, the author card at the end of a post, and link previews
 * (description, Open Graph / X cards, BlogPosting structured data).
 */

if (!defined('ABSPATH')) {
	exit;
}

/* ---------- Series ---------- */

/**
 * "Series" groups posts that belong together (a multi-part tutorial, a trip). Writers pick it in
 * the editor sidebar like a tag; the article then shows its place in the series and the full
 * list in order of publication.
 */
add_action('init', static function (): void {
	register_taxonomy('lg_series', array('post'), array(
		'labels'            => array(
			'name'          => __('Series', 'liquid-glass'),
			'singular_name' => __('Series', 'liquid-glass'),
			'search_items'  => __('Search series', 'liquid-glass'),
			'all_items'     => __('All series', 'liquid-glass'),
			'edit_item'     => __('Edit series', 'liquid-glass'),
			'update_item'   => __('Update series', 'liquid-glass'),
			'add_new_item'  => __('Add new series', 'liquid-glass'),
			'new_item_name' => __('New series name', 'liquid-glass'),
			'menu_name'     => __('Series', 'liquid-glass'),
			'not_found'     => __('No series found.', 'liquid-glass'),
		),
		'description'       => __('Posts that belong together, read in order.', 'liquid-glass'),
		'public'            => true,
		'hierarchical'      => false,
		'show_in_rest'      => true,
		'show_admin_column' => true,
		'rewrite'           => array('slug' => 'series'),
	));
});

/**
 * The post's series with all of its posts, oldest first.
 *
 * @return array{term: WP_Term, posts: WP_Post[], index: int}|null
 */
function liquid_glass_post_series(int $post_id): ?array {
	$terms = get_the_terms($post_id, 'lg_series');
	if (!is_array($terms) || $terms === array()) {
		return null;
	}
	$term  = $terms[0];
	$posts = get_posts(array(
		'post_type'      => 'post',
		'post_status'    => 'publish',
		'posts_per_page' => -1,
		'orderby'        => 'date ID',
		'order'          => 'ASC',
		'tax_query'      => array(array('taxonomy' => 'lg_series', 'field' => 'term_id', 'terms' => $term->term_id)), // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_tax_query
	));
	if (count($posts) < 2) {
		return null;
	}
	$index = 0;
	foreach ($posts as $i => $p) {
		if ((int) $p->ID === $post_id) {
			$index = $i + 1;
			break;
		}
	}
	return $index > 0 ? array('term' => $term, 'posts' => $posts, 'index' => $index) : null;
}

function liquid_glass_series_box(array $series, int $post_id): void {
	$count = count($series['posts']);
	$next  = $series['posts'][$series['index']] ?? null;
	?>
	<nav id="lg-series" class="lg-card lg-glass lg-series" aria-label="<?php esc_attr_e('Series', 'liquid-glass'); ?>" data-lg-refract>
		<p class="lg-series__eyebrow"><?php esc_html_e('Series', 'liquid-glass'); ?></p>
		<h2 class="lg-series__title"><a href="<?php echo esc_url(get_term_link($series['term'])); ?>"><?php echo esc_html($series['term']->name); ?></a></h2>
		<div class="lg-series__progress" style="--p: <?php echo esc_attr((string) round($series['index'] / $count, 4)); ?>;" aria-hidden="true"></div>
		<p class="lg-series__count">
			<?php
			/* translators: 1: part number, 2: number of parts */
			echo esc_html(sprintf(__('Part %1$d of %2$d', 'liquid-glass'), $series['index'], $count));
			?>
		</p>
		<ol class="lg-series__list">
			<?php foreach ($series['posts'] as $p) :
				$current = (int) $p->ID === $post_id;
				?>
				<li class="lg-series__item<?php echo $current ? ' is-current' : ''; ?>">
					<?php if ($current) : ?>
						<span aria-current="page"><?php echo esc_html(get_the_title($p)); ?></span>
					<?php else : ?>
						<a href="<?php echo esc_url(get_permalink($p)); ?>"><?php echo esc_html(get_the_title($p)); ?></a>
					<?php endif; ?>
				</li>
			<?php endforeach; ?>
		</ol>
		<?php if ($next instanceof WP_Post) : ?>
			<a class="lg-pill lg-btn--accent lg-series__next" href="<?php echo esc_url(get_permalink($next)); ?>" data-lg-cursor="highlight">
				<?php
				/* translators: 1: part number, 2: number of parts */
				echo esc_html(sprintf(__('Next in series (%1$d / %2$d)', 'liquid-glass'), $series['index'] + 1, $count));
				?>
				<span aria-hidden="true">&rarr;</span>
			</a>
		<?php endif; ?>
	</nav>
	<?php
}

/* ---------- Author card ---------- */

function liquid_glass_author_card(): void {
	if (lg_opt('post_author_card', 'true') !== 'true') {
		return;
	}
	$name   = lg_opt('sidebar_auther_name', get_bloginfo('name'));
	$bio    = lg_opt('sidebar_author_description', get_bloginfo('description'));
	$avatar = lg_opt('sidebar_auther_image', '');
	if ($avatar === '') {
		$avatar = (string) get_avatar_url(get_option('admin_email'), array('size' => 160));
	}
	$link = liquid_glass_profile_link('avatar');
	?>
	<aside class="lg-card lg-glass lg-author-card" aria-label="<?php esc_attr_e('About the author', 'liquid-glass'); ?>" data-lg-refract>
		<?php if ($avatar !== '') : ?>
			<img class="lg-author-card__avatar" src="<?php echo esc_url($avatar); ?>" alt="" width="64" height="64" loading="lazy" decoding="async" />
		<?php endif; ?>
		<div class="lg-author-card__text">
			<p class="lg-author-card__eyebrow"><?php esc_html_e('Written by', 'liquid-glass'); ?></p>
			<p class="lg-author-card__name">
				<?php if ($link) : ?>
					<a href="<?php echo esc_url($link['url']); ?>"<?php if (!empty($link['new_tab'])) : ?> target="_blank" rel="noopener noreferrer"<?php endif; ?>><?php echo esc_html($name); ?></a>
				<?php else : ?>
					<?php echo esc_html($name); ?>
				<?php endif; ?>
			</p>
			<?php if (trim((string) $bio) !== '') : ?>
				<p class="lg-author-card__bio"><?php echo esc_html($bio); ?></p>
			<?php endif; ?>
			<?php if (has_nav_menu('leftbar_author_links')) : ?>
				<?php
				wp_nav_menu(array(
					'theme_location' => 'leftbar_author_links',
					'container'      => false,
					'menu_class'     => 'lg-author-card__links',
					'depth'          => 1,
					'fallback_cb'    => false,
				));
				?>
			<?php endif; ?>
		</div>
	</aside>
	<?php
}

/* ---------- Link previews ---------- */

/**
 * SEO plugins print their own description and social tags; two sets confuse the sites that read
 * them, so the theme steps aside whenever one is active.
 */
function liquid_glass_seo_plugin_active(): bool {
	return defined('WPSEO_VERSION')            // Yoast SEO
		|| defined('RANK_MATH_VERSION')        // Rank Math
		|| defined('AIOSEO_VERSION')           // All in One SEO
		|| defined('SEOPRESS_VERSION')         // SEOPress
		|| defined('THE_SEO_FRAMEWORK_VERSION') // The SEO Framework
		|| class_exists('Jetpack') && method_exists('Jetpack', 'is_module_active') && Jetpack::is_module_active('seo-tools')
		|| (bool) apply_filters('liquid_glass_disable_meta_tags', false);
}

function liquid_glass_meta_description(): string {
	if (is_singular()) {
		$post = get_queried_object();
		if ($post instanceof WP_Post && !post_password_required($post)) {
			$text = has_excerpt($post) ? (string) $post->post_excerpt : (string) $post->post_content;
			$text = wp_strip_all_tags(strip_shortcodes($text));
			return trim((string) preg_replace('/\s+/u', ' ', wp_html_excerpt($text, 155, '…')));
		}
		return '';
	}
	if (is_category() || is_tag() || is_tax()) {
		$desc = wp_strip_all_tags((string) term_description());
		if (trim($desc) !== '') {
			return trim(wp_html_excerpt($desc, 155, '…'));
		}
	}
	$tagline = trim((string) get_bloginfo('description'));
	// Sites coming from Argon may have filled in its own SEO description instead of the tagline.
	return $tagline !== '' ? $tagline : trim((string) get_option('argon_seo_description', ''));
}

add_action('wp_head', static function (): void {
	if (liquid_glass_seo_plugin_active()) {
		return;
	}
	$desc  = liquid_glass_meta_description();
	$site  = get_bloginfo('name');
	$title = wp_get_document_title();
	$url   = '';
	if (is_singular()) {
		$url = (string) get_permalink();
	} elseif (is_front_page() || is_home()) {
		$url = home_url('/');
	} elseif (is_category() || is_tag() || is_tax()) {
		$link = get_term_link(get_queried_object());
		$url  = is_string($link) ? $link : '';
	}
	$image = '';
	if (is_singular()) {
		$cover = liquid_glass_post_cover((int) get_queried_object_id(), 'large');
		$image = $cover['url'];
	}
	if ($image === '' && has_site_icon()) {
		$image = (string) get_site_icon_url(512);
	}
	$is_article = is_singular('post');

	echo "\n";
	if ($desc !== '') {
		echo '<meta name="description" content="' . esc_attr($desc) . '" />' . "\n";
	}
	$tags = array(
		'og:type'      => $is_article ? 'article' : 'website',
		'og:site_name' => $site,
		'og:title'     => is_singular() ? get_the_title(get_queried_object_id()) : $title,
		'og:locale'    => str_replace('-', '_', get_bloginfo('language')),
	);
	if ($url !== '') {
		$tags['og:url'] = $url;
	}
	if ($desc !== '') {
		$tags['og:description'] = $desc;
	}
	if ($image !== '') {
		$tags['og:image'] = $image;
	}
	foreach ($tags as $prop => $value) {
		echo '<meta property="' . esc_attr($prop) . '" content="' . esc_attr((string) $value) . '" />' . "\n";
	}
	if ($is_article) {
		echo '<meta property="article:published_time" content="' . esc_attr(get_the_date(DATE_W3C)) . '" />' . "\n";
		echo '<meta property="article:modified_time" content="' . esc_attr(get_the_modified_date(DATE_W3C)) . '" />' . "\n";
	}
	echo '<meta name="twitter:card" content="' . ($image !== '' && is_singular() ? 'summary_large_image' : 'summary') . '" />' . "\n";

	if ($is_article && !post_password_required()) {
		$post_id = (int) get_queried_object_id();
		$data    = array(
			'@context'         => 'https://schema.org',
			'@type'            => 'BlogPosting',
			'headline'         => wp_strip_all_tags(get_the_title($post_id)),
			'datePublished'    => get_the_date(DATE_W3C, $post_id),
			'dateModified'     => get_the_modified_date(DATE_W3C, $post_id),
			'mainEntityOfPage' => get_permalink($post_id),
			'author'           => array('@type' => 'Person', 'name' => lg_opt('sidebar_auther_name', $site)),
			'publisher'        => array('@type' => 'Organization', 'name' => $site),
		);
		if ($desc !== '') {
			$data['description'] = $desc;
		}
		if ($image !== '') {
			$data['image'] = $image;
		}
		echo '<script type="application/ld+json">' . wp_json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . '</script>' . "\n";
	}
}, 5);
