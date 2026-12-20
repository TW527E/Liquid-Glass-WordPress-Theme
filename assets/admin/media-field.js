/**
 * Settings page: a "Choose image" button for image URL fields (marked 'media' in the schema).
 * It fills the text field with the picked file's full URL, so an animated GIF stays animated
 * (WordPress's resized copies of a GIF are still images).
 */
(function () {
	'use strict';
	if (!window.wp || !wp.media) return;
	var t = window.LG_MEDIA_FIELD || {};

	function preview(id) {
		var input = document.getElementById(id);
		var box = document.querySelector('.lg-media-preview[data-for="' + id + '"]');
		if (!input || !box) return;
		box.textContent = '';
		var url = input.value.trim();
		if (!url) return;
		var img = document.createElement('img');
		img.alt = '';
		img.src = url;
		box.appendChild(img);
	}

	document.querySelectorAll('.lg-media-pick').forEach(function (btn) {
		var id = btn.getAttribute('data-target');
		var input = document.getElementById(id);
		if (!input) return;
		var frame;
		btn.addEventListener('click', function () {
			if (!frame) {
				frame = wp.media({ title: t.title, button: { text: t.button }, library: { type: 'image' }, multiple: false });
				frame.on('open', function () {
					if (frame.content.mode() !== 'browse') frame.content.mode('browse');
				});
				frame.on('select', function () {
					var picked = frame.state().get('selection').first();
					if (!picked) return;
					input.value = picked.toJSON().url;
					preview(id);
				});
			}
			frame.open();
		});
		input.addEventListener('change', function () { preview(id); });
	});
})();
