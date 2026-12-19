#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export LC_ALL=C
pot=$(mktemp)
trap 'rm -f "$pot"' EXIT
# Match the domain-bearing signatures only. Core's own messages have one fewer argument.
sed -nE 's/^(Theme Name|Description|Author|Author URI): (.*)$/<?php __("\2", "liquid-glass");/p' style.css |
xgettext --language=PHP --no-check=url --from-code=UTF-8 --add-comments=translators: --no-wrap \
  -k -k__:1,2t -k_e:1,2t -k_x:1,2c,3t -k_ex:1,2c,3t -k_n:1,2,4t -k_nx:1,2,4c,5t \
  -kesc_html__:1,2t -kesc_html_e:1,2t -kesc_html_x:1,2c,3t \
  -kesc_attr__:1,2t -kesc_attr_e:1,2t -kesc_attr_x:1,2c,3t \
  -o "$pot" ./*.php inc/*.php template-parts/*.php -
for locale in en_US ru_RU zh_TW; do
  po="languages/$locale.po"
  msgcmp --no-fuzzy-matching "$po" "$pot"
  msgfmt -c --statistics -o /dev/null "$po"
done
