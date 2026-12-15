# Elementor traps

Fourteen CSS traps and one cache trap. Each one cost a real debugging cycle.
Read the list before styling a section, not after the bug. When you find one of
them in a page, check every sibling element, state and breakpoint for the same
pattern in the same session.

<a id="boxed-container-padding"></a>

### Padding on a boxed container adds up

**Symptom:** the inset is larger than the value you set, such as 52px instead of
36px. On mobile, the desktop padding comes back.

**Cause:** a boxed container has its own padding on an inner element,
`.e-con-inner`. Padding on the outer `.elementor-element-*` is added to it
(16 outer + 36 inner = 52).

**Fix:** find the inner element with `:scope > .e-con-inner` and set the padding
there. Zero it explicitly on mobile, where it keeps the desktop value.

<a id="widget-top-margin"></a>

### The margin is not on the element you target

**Symptom:** a margin override has no effect, or the gap above a widget stays.

**Cause:** the margin often sits on `.elementor-widget-container`, not on
`.elementor-element`.

**Fix:** inspect which node carries the margin and make the selector match it.

<a id="gap-collapsed-children"></a>

### A collapsed child still takes a gap

**Symptom:** a closed accordion item leaves extra space under its title.

**Cause:** flex `gap` applies to children with zero height. Collapsed but present
is not the same as `display: none`.

**Fix:** remove the closed child from the layout with `display: none`, or move
the spacing from `gap` into the child so it collapses too.

<a id="gap-plus-margin"></a>

### Gap and child margin add up

**Symptom:** spacing between items is the sum of two values.

**Cause:** `gap` on the container and `margin` on the children both apply.

**Fix:** use one mechanism and zero the other.

<a id="br-lists"></a>

### Lists made with `<br>` ignore gap

**Symptom:** changing `gap` does nothing to the space between lines.

**Cause:** the list is a single `<p>` with `<br>`, so there are no children to
space.

**Fix:** set the pitch with `line-height = line + gap`, or rebuild it as a real
list.

<a id="comma-selectors"></a>

### A comma list applies the suffix only to the last item

**Symptom:** the effect works only on the last element.

**Cause:** in `A, B, C .desc { ... }`, the `.desc` part belongs to `C` alone.

**Fix:** repeat the suffix for each item (`A .desc, B .desc, C .desc`). Generate
the list with a loop when it is long.

<a id="stroke-icons"></a>

### A line icon turns into a blob

**Symptom:** recoloring an arrow or check icon does nothing, or fills it solid.

**Cause:** the icon is an open path drawn with `stroke` and `fill="none"`.
Setting `fill` on the path fills the open shape. The Button widget does it by
itself: its hover text color is also applied as `fill` on the icon's `svg`.

**Fix:** recolor with `path { stroke: ... }` and leave `fill` alone. In a button,
add `fill: none !important` on the `svg`, or the arrow fills up on hover only.
Put `stroke` and `fill` of each icon in the measurement spec, and look at every
button and icon in the `:hover` state, which the spec does not cover.

<a id="icon-stroke-scaling"></a>

### The same icon looks washed out when small

**Symptom:** an icon that is crisp at 36px looks thin and faded at 16px.

**Cause:** stroke width scales with the SVG, so 2px becomes about 0.9px.

**Fix:** `vector-effect: non-scaling-stroke` keeps the stroke at 2px at every
size.

<a id="transform-centering"></a>

### Centering with transform freezes a widget

**Symptom:** a menu or panel stops opening or closing after you center it.

**Cause:** your `transform` replaces the `transform: scaleY()` that Elementor
animates.

**Fix:** center animated elements with `left`/`right` or `margin`.

<a id="hover-bold-resize"></a>

### Bold on hover resizes the container

**Symptom:** a dropdown changes width when an item is hovered.

**Cause:** `width: max-content` is computed again with the wider bold text.

**Fix:** set a fixed width, measured with the text in bold.

<a id="dropdown-borders"></a>

### A stray bar beside dropdown items

**Symptom:** a thick vertical line appears on the left of menu items.

**Cause:** Elementor nav items ship with `border-left: 8px solid`.

**Fix:** reset all four borders when you restyle the item.

<a id="legacy-custom-css"></a>

### Old custom CSS fights yours

**Symptom:** your rule does not apply, or a marker check skips your block.

**Cause:** the page already has `custom_css` blocks with their own markers and
`@media` rules.

**Fix:** search the existing CSS first. Append your block last, with a new
marker, and use `!important` only against the rule that conflicts.

<a id="global-typography"></a>

### Changing the heading tag does not restyle it

**Symptom:** switching a heading from h3 to h2 changes nothing on screen, and
`settings.typography_typography` looks empty.

**Cause:** the link to global typography lives in `settings.__globals__`, and the
generated CSS targets the element class, not the tag.

**Fix:** read `settings.__globals__` before deciding that typography is unset.
Do not hardcode values to pin what the class already pins. To prove it, change a
test element in the same context and compare before and after with
`scripts/pixel-diff.py`.

<a id="background-image-size"></a>

### Background photos ship the original file

**Symptom:** hundreds of extra KB on mobile, with no visible difference.

**Cause:** an image set with `style.backgroundImage` or as a container background
gets no `srcset`, so every device downloads the original.

**Fix:** point to a size WordPress already generated. For retina, use twice the
largest rendered CSS size.

<a id="stale-cache"></a>

### The user still sees the old page

**Symptom:** a screenshot shows the page before the fix, while your measurements
of the live DOM are correct.

**Cause:** one cache layer was missed. Elementor caches compiled CSS in post meta
and in files, and page cache plugins, often two at once, store the full HTML.
Warming with a query string (`?warm=1`, `?nocache`) fills nothing, because most
page caches skip those URLs.

**Fix:** purge every layer with `scripts/elementor-flush.php`, then request each
clean URL twice with `scripts/warm.sh`. Confirm with the cache header of the
second request. Do this before diagnosing the layout again.
