<?php
/** Load Argon's shipped save functions for posts using the original block names. */

if (!defined('ABSPATH')) {
	exit;
}

add_action('init', function (): void {
	$handle = 'liquid-glass-argon-blocks';
	$base   = get_template_directory_uri() . '/assets/blocks/';
	wp_register_script($handle, $base . 'argon-legacy.js', array('wp-blocks', 'wp-block-editor', 'wp-components', 'wp-element'), LIQUID_GLASS_VERSION, true);
	wp_register_style($handle, $base . 'argon-legacy-editor.css', array('wp-edit-blocks'), LIQUID_GLASS_VERSION);
	foreach (array('alert', 'admonition', 'collapse', 'github', 'timeline', 'progressbar', 'todolist', 'tabpanel') as $type) {
		register_block_type('argon/' . $type, array('editor_script' => $handle, 'editor_style' => $handle));
	}
});

add_action('enqueue_block_editor_assets', function (): void {
	wp_localize_script('liquid-glass-argon-blocks', 'LiquidGlassLegacyBlockStrings', array(
		'提示' => __('Alert', 'liquid-glass'),
		'警告' => __('Admonition', 'liquid-glass'),
		'折叠区块' => __('Collapse Block', 'liquid-glass'),
		'时间线' => __('Timeline', 'liquid-glass'),
		'进度条' => __('Progress Bar', 'liquid-glass'),
		'Github Repo 信息卡' => __('GitHub Repository Card', 'liquid-glass'),
		'Tab 面板' => __('Tab Panel', 'liquid-glass'),
		'Todo List' => __('Todo List', 'liquid-glass'),
		'区块设置' => __('Block Settings', 'liquid-glass'),
		'颜色' => __('Color', 'liquid-glass'),
		'图标' => __('Icon', 'liquid-glass'),
		'Font Awesome 中的图标名，留空则不显示' => __('Font Awesome icon name. Leave blank to hide the icon.', 'liquid-glass'),
		'浏览图标' => __('View icons', 'liquid-glass'),
		'标题' => __('Title', 'liquid-glass'),
		'内容' => __('Content', 'liquid-glass'),
		'部件' => __('Components', 'liquid-glass'),
		'状态' => __('Status', 'liquid-glass'),
		'默认折叠' => __('Collapsed by Default', 'liquid-glass'),
		'左边框' => __('Left Border', 'liquid-glass'),
		'进度 (%)' => __('Progress (%)', 'liquid-glass'),
		'时间' => __('Time', 'liquid-glass'),
		'动画' => __('Animations', 'liquid-glass'),
		'条目内容' => __('Item content…', 'liquid-glass'),
		'+ 添加节点' => __('+ Add Node', 'liquid-glass'),
		'+ 添加条目' => __('+ Add Item', 'liquid-glass'),
		'+ 添加 Tab' => __('+ Add Tab', 'liquid-glass'),
		'移除此项' => __('Remove item', 'liquid-glass'),
		'切换时的淡入动画' => __('Fade animation when switching', 'liquid-glass'),
		'Repo 描述将会显示在这里' => __('The repository description appears here.', 'liquid-glass'),
	));
});

add_filter('block_categories_all', function (array $categories): array {
	$categories[] = array('slug' => 'argon', 'title' => __('Argon', 'liquid-glass'));
	return $categories;
});

/**
 * A colour from an inline style, as Argon's blocks saved it ("#f75676", "rgba(...)").
 * Fully transparent colours (Argon's collapse default, "#ffffff00") count as none.
 */
function liquid_glass_legacy_color(string $style, string $property): string {
	if (!preg_match('/(?:^|;)\s*' . preg_quote($property, '/') . '\s*:\s*(#[0-9a-fA-F]{3,8}|rgba?\([0-9.,\s%]+\))/', $style, $m)) {
		return '';
	}
	$color = $m[1];
	if (preg_match('/^#(?:[0-9a-fA-F]{3}0|[0-9a-fA-F]{6}00)$/', $color) || preg_match('/^rgba\([^)]*,\s*0(?:\.0+)?\s*\)$/', $color)) {
		return '';
	}
	return $color;
}

/**
 * Argon's blocks were saved as static HTML styled by Argon's own CSS and script. Old posts keep
 * that HTML; give it this theme's look: the picked colour becomes --sc-tone (theme.css tints with
 * it instead of painting solid blocks), collapse titles become buttons, and GitHub cards are
 * filled in on the server like the [github] shortcode.
 */
add_filter('render_block', function (string $html, array $block): string {
	$name = (string) ($block['blockName'] ?? '');
	if (strpos($name, 'argon/') !== 0 || $html === '') {
		return $html;
	}

	if ($name === 'argon/github') {
		$p = new WP_HTML_Tag_Processor($html);
		if (!$p->next_tag()) {
			return $html;
		}
		$card = lg_sc_github(array(
			'author'  => (string) $p->get_attribute('data-author'),
			'project' => (string) $p->get_attribute('data-project'),
		));
		return $card !== '' ? $card : $html;
	}

	$p = new WP_HTML_Tag_Processor($html);
	if (!$p->next_tag()) {
		return $html;
	}
	// The editor adds this class when it saves; theme.css and main.ts key on it, so make sure.
	$p->add_class('wp-block-' . str_replace('/', '-', $name));

	if (in_array($name, array('argon/alert', 'argon/admonition', 'argon/collapse'), true)) {
		$style = (string) $p->get_attribute('style');
		$color = liquid_glass_legacy_color($style, $name === 'argon/alert' ? 'background-color' : 'border-left-color');
		if ($color !== '') {
			$p->set_attribute('style', '--sc-tone:' . $color);
		} else {
			$p->remove_attribute('style');
		}
		$collapsed = $name === 'argon/collapse' && $p->has_class('collapsed');
		// A link inside a role="button" title would be hidden from screen readers. Then the
		// chevron alone is the button, named by the title text; clicking the title still works.
		$title_link = $name === 'argon/collapse'
			&& preg_match('/class="collapse-block-title-inner"[^>]*>(.*?)<i class="collapse-icon/s', $html, $m)
			&& preg_match('/<a[\s>]/i', $m[1]);
		$label_id = $title_link ? wp_unique_id('lg-collapse-') : '';
		while ($p->next_tag()) {
			if ($p->has_class('admonition-title') || $p->has_class('collapse-block-title')) {
				// The title's own tint came from the same colour; theme.css draws it.
				$p->remove_attribute('style');
			}
			if ($p->has_class($title_link ? 'collapse-icon' : 'collapse-block-title')) {
				$p->set_attribute('role', 'button');
				$p->set_attribute('tabindex', '0');
				$p->set_attribute('aria-expanded', $collapsed ? 'false' : 'true');
				if ($label_id !== '') {
					$p->set_attribute('aria-labelledby', $label_id);
				}
			}
			if ($label_id !== '' && $p->has_class('collapse-block-title-inner')) {
				$p->set_attribute('id', $label_id);
			}
			if ($p->has_class('collapse-block-body')) {
				// Shown and hidden by the block's "collapsed" class instead (main.ts toggles it).
				$p->remove_attribute('style');
			}
		}
		return $p->get_updated_html();
	}

	if ($name === 'argon/tabpanel') {
		while ($p->next_tag(array('class_name' => 'nav-link'))) {
			$p->set_attribute('aria-selected', $p->has_class('active') ? 'true' : 'false');
			$controls = (string) $p->get_attribute('aria-controls');
			if ($controls !== '') {
				$p->set_attribute('aria-controls', ltrim($controls, '#'));
			}
		}
		return $p->get_updated_html();
	}

	return $p->get_updated_html();
}, 10, 2);
