// Builds the demo page for Elementor (containers and classic widgets, no Pro)
// from the values in demo/figma/nodes.json.
// Usage: node make-page.mjs > ../home.json        the template to import
//        node make-page.mjs media.json            only the element tree
// media.json maps each file of demo/images to { id, url } in a media library.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');
const PUBLIC = 'https://raw.githubusercontent.com/flavioricardo/figma-elementor-fidelity/main/demo/images/';
const library = process.argv[2];
const media = library ? JSON.parse(readFileSync(library, 'utf8'))
  : Object.fromEntries(readdirSync(new URL('../images/', import.meta.url)).sort().map((file, index) => [file, { id: index + 1, url: PUBLIC + file }]));
const [desktop, mobile] = JSON.parse(read('../figma/nodes.json')).frames
  .map((frame) => new Map(frame.nodes.map((node) => [node.path, node])));

const px = (size) => ({ unit: 'px', size, sizes: [] });
const sides = (top, right = top, bottom = top, left = right) => ({ unit: 'px', top: `${top}`, right: `${right}`, bottom: `${bottom}`, left: `${left}`, isLinked: false });
const percent = (size) => ({ unit: '%', size, sizes: [] });
const withSettings = (element, settings) => ({ ...element, settings: { ...element.settings, ...settings } });
const gap = (size) => ({ unit: 'px', column: `${size}`, row: `${size}`, isLinked: true, size });
const id = (name) => createHash('sha1').update(name).digest('hex').slice(0, 7);

/** Sets `key` for desktop and, when given, `key_mobile`. */
const both = (key, wide, narrow) => ({ [key]: wide, ...(narrow !== undefined && { [`${key}_mobile`]: narrow }) });

function container(name, settings, children, isInner = true) {
  return { id: id(name), elType: 'container', isInner, elements: children, settings: {
    content_width: 'full', flex_gap: gap(0), padding: sides(0), padding_mobile: sides(0), css_classes: name, ...settings } };
}
const section = (name, settings, children) => container(name, settings, children, false);
const widget = (type, name, settings) => ({ id: id(name), elType: 'widget', widgetType: type, isInner: false, elements: [], settings: { _css_classes: name, ...settings } });
const background = (color) => ({ background_background: 'classic', background_color: color });
// The wheels repeat what the text next to them says: decorative, alt stays empty.
const image = (file) => ({ ...media[file], alt: '', source: 'library', size: '' });
const icon = (file) => ({ value: media[file], library: 'svg' });
const widgetWidth = (wide, narrow) => ({ _element_width: 'initial', _element_custom_width: px(wide), _element_width_mobile: 'initial', _element_custom_width_mobile: narrow });

/** Typography settings of a Figma text, for both widths. */
function typography(path, prefix = 'typography') {
  const settings = { [`${prefix}_typography`]: 'custom' };
  for (const [nodes, suffix] of [[desktop, ''], [mobile, '_mobile']]) {
    const { type } = nodes.get(path);
    Object.assign(settings, {
      [`${prefix}_font_size${suffix}`]: px(type.size),
      [`${prefix}_line_height${suffix}`]: px(type.lineHeight),
      [`${prefix}_letter_spacing${suffix}`]: px(type.letterSpacing),
    });
    if (!suffix) Object.assign(settings, { [`${prefix}_font_family`]: type.family, [`${prefix}_font_weight`]: `${type.weight}` });
  }
  return settings;
}

// On mobile a column fills the screen: 320px is only its width at 360.
const textWidth = (path) => widgetWidth(desktop.get(path).box[2], percent(100));
const heading = (name, path, tag, html = desktop.get(path).text) => widget('heading', name, {
  title: html, header_size: tag, title_color: desktop.get(path).color, ...typography(path), ...textWidth(path) });
const text = (name, path, { hug = false } = {}) => widget('text-editor', name, {
  editor: `<p>${desktop.get(path).text}</p>`, text_color: desktop.get(path).color, ...typography(path),
  ...(hug ? { _element_width: 'auto', _element_width_mobile: 'auto' } : textWidth(path)) });

const button = (name, path, hover) => widget('button', `${name} fd-arrow`, {
  text: 'Book a build', link: { url: 'mailto:hello@crosslace.example', is_external: '', nofollow: '' },
  selected_icon: icon('arrow.svg'), icon_align: 'row-reverse', icon_indent: px(12),
  ...typography(`${path} / Label`), button_text_color: desktop.get(`${path} / Label`).color, hover_color: desktop.get(`${path} / Label`).color,
  ...background(desktop.get(path).background), button_background_hover_background: 'classic', button_background_hover_color: hover,
  border_radius: sides(28), text_padding: sides(16, 24, 16, 28), align_mobile: 'justify', _element_width: 'auto', _element_width_mobile: 'inherit' });

const MARK = '<svg class="fd-logo-mark" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2A10 10 0 1 1 12 22A10 10 0 1 1 12 2ZM5 5L14 21M19 5L10 21M3 10.5H21" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const logo = (name) => widget('html', name, { _element_width: 'auto', html: `<a class="fd-logo" href="#top">${MARK}<span class="fd-logo-name">Crosslace</span></a>` });
const LINKS = '<a href="#builds">Builds</a><a href="#questions">Questions</a><a href="#visit">Visit</a>';

const BUILDS = [['Card Radial', 'wheel-radial.svg'], ['Card Two-cross', 'wheel-two-cross.svg'], ['Card Three-cross', 'wheel-three-cross.svg']];
const ANSWERS = [
  desktop.get('Questions / Accordion / Question 1 / Answer').text,
  'About ten working days once we have your parts. We call you when the wheel is ready to collect or ship.',
  'Usually once. Spokes settle in the first 300 km, so bring the wheel back after that and we true it for free.',
  'Two-cross and three-cross. A radial wheel cannot take the twist that a disc brake puts on the hub.',
];
const ACCORDION = 'Questions / Accordion';

const page = [
  section('fd-style', {}, [widget('html', 'fd-css', { html: `<style>\n${read('page.css')}</style>` })]),

  section('fd-header', { html_tag: 'header', _element_id: 'top', ...background('#8ED4C5'), ...both('min_height', px(96), px(72)),
    content_width: 'boxed', boxed_width: px(1200), padding: sides(0, 40), padding_mobile: sides(0, 20),
    flex_direction: 'row', flex_direction_mobile: 'row', flex_justify_content: 'space-between', flex_align_items: 'center' }, [
    logo('fd-header-logo'),
    widget('html', 'fd-header-menu', { _element_width: 'auto', html: `<nav class="fd-nav" aria-label="Main">${LINKS}</nav>`
      + `<details class="fd-menu"><summary class="fd-menu-button" aria-label="Menu"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7H20M4 12H20M4 17H20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></summary><nav aria-label="Mobile" onclick="this.parentNode.open = false">${LINKS}</nav></details>` }),
  ]),

  section('fd-main', { html_tag: 'main' }, [
  section('fd-hero', { ...background('#8ED4C5'), ...both('min_height', px(680), px(800)), content_width: 'boxed', boxed_width: px(1200),
    padding: sides(0, 40), padding_mobile: sides(32, 20, 0, 20), flex_direction: 'row', flex_direction_mobile: 'column', flex_align_items: 'center', flex_align_items_mobile: 'flex-start' }, [
    container('fd-hero-text', { ...both('width', px(560), percent(100)), width_tablet: px(440), ...both('flex_gap', gap(32), gap(24)) }, [
      heading('fd-hero-title', 'Hero / Hero text / Title', 'h1'),
      text('fd-hero-lead', 'Hero / Hero text / Lead'),
      button('fd-hero-button', 'Hero / Hero text / Book a build', '#4A2A5E'),
    ]),
    widget('image', 'fd-hero-wheel', { image: image('wheel-three-cross.svg'), image_size: 'full' }),
  ]),

  section('fd-builds', { _element_id: 'builds', content_width: 'boxed', boxed_width: px(1200), padding: sides(120, 40), padding_tablet: sides(96, 40), padding_mobile: sides(72, 20), ...both('flex_gap', gap(72), gap(40)) }, [
    container('fd-builds-heading', { flex_direction: 'row', flex_direction_mobile: 'column', flex_justify_content: 'space-between', flex_align_items: 'flex-end', flex_align_items_mobile: 'flex-start', ...both('flex_gap', gap(24), gap(16)) }, [
      // The only mobile text that Figma keeps narrower than its column.
      withSettings(heading('fd-builds-title', 'Builds / Builds heading / Title', 'h2'), { _element_custom_width_mobile: px(240) }),
      text('fd-builds-intro', 'Builds / Builds heading / Intro'),
    ]),
    container('fd-cards', { flex_direction: 'row', flex_direction_mobile: 'column', ...both('flex_gap', gap(24), gap(40)) }, BUILDS.map(([card, file], index) => {
      const path = `Builds / Cards / ${card}`, name = `fd-card-${index + 1}`;
      return container(name, { ...both('width', px(384), percent(100)), flex_direction: 'column', flex_direction_mobile: 'row', flex_align_items: 'flex-start', ...both('flex_gap', gap(32), gap(20)) }, [
        widget('image', `${name}-wheel`, { image: image(file), image_size: 'full', ...widgetWidth(320, px(96)), ...both('width', px(320), px(96)) }),
        container(`${name}-text`, { ...both('width', px(384), { unit: 'custom', size: 'calc(100% - 116px)', sizes: [] }), ...both('flex_gap', gap(12), gap(8)) }, [
          heading(`${name}-title`, `${path} / Text / Title`, 'h3'),
          text(`fd-card-description`, `${path} / Text / Description`),
          text(`fd-card-spec`, `${path} / Text / Spec`),
        ].map((element) => ({ ...element, id: id(`${name}${element.settings._css_classes}`) }))),
      ]);
    })),
  ]),

  section('fd-questions', { _element_id: 'questions', ...background('#E8F5F1'), content_width: 'boxed', boxed_width: px(1200), padding: sides(120, 40), padding_tablet: sides(96, 40), padding_mobile: sides(72, 20),
    flex_direction: 'row', flex_direction_mobile: 'column', flex_justify_content: 'space-between', flex_align_items: 'flex-start', ...both('flex_gap', gap(24), gap(24)) }, [
    container('fd-questions-heading', { ...both('width', px(384), percent(100)), flex_gap: gap(16) }, [
      heading('fd-questions-title', 'Questions / Questions heading / Title', 'h2'),
      text('fd-questions-contact', 'Questions / Questions heading / Contact'),
    ]),
    { ...widget('nested-accordion', 'fd-accordion', {
      items: ANSWERS.map((_, index) => ({ _id: id(`item${index}`), item_title: desktop.get(`${ACCORDION} / Question ${index + 1} / Question row / Question`).text })),
      accordion_item_title_icon: icon('plus.svg'), accordion_item_title_icon_active: icon('minus.svg'), title_tag: 'h3',
      accordion_item_title_position_horizontal: 'stretch', accordion_item_title_icon_position: 'end', content_border_border: 'none', default_state: 'expanded', accordion_item_title_space_between: px(0), accordion_item_title_distance_from_content: px(12),
      icon_size: px(20), normal_title_color: '#2B1638', hover_title_color: '#2B1638', active_title_color: '#2B1638',
      ...typography(`${ACCORDION} / Question 1 / Question row / Question`, 'title_typography'), ...textWidth(ACCORDION),
    }), elements: ANSWERS.map((answer, index) => {
      const element = text(`fd-answer-${index + 1}`, `${ACCORDION} / Question 1 / Answer`);
      element.settings.editor = `<p>${answer}</p>`;
      return container(`fd-answer-box-${index + 1}`, { _title: `item #${index + 1}` }, [element]);
    }) },
  ]),

  section('fd-closing-section', { _element_id: 'visit', content_width: 'boxed', boxed_width: px(1200), padding: sides(120, 40), padding_tablet: sides(96, 40), padding_mobile: sides(0) }, [
    container('fd-closing', { ...background('#2B1638'), ...both('border_radius', sides(32), sides(0)), padding: sides(72), padding_tablet: sides(48), padding_mobile: sides(64, 20),
      flex_direction: 'row', flex_direction_mobile: 'column', flex_justify_content: 'space-between', flex_align_items: 'center', flex_align_items_mobile: 'flex-start', ...both('flex_gap', gap(48), gap(32)) }, [
      container('fd-closing-text', { ...both('width', px(640), percent(100)), flex_gap: gap(16) }, [
        heading('fd-closing-title', 'Closing / Closing panel / Closing text / Title', 'h2', 'Bring a hub.<br>Leave with a wheel.'),
        text('fd-closing-hours', 'Closing / Closing panel / Closing text / Hours'),
      ]),
      button('fd-closing-button', 'Closing / Closing panel / Book a build', '#FFFFFF'),
    ]),
  ]),

  ]),

  section('fd-footer', { html_tag: 'footer', content_width: 'boxed', boxed_width: px(1200), padding: sides(0, 40, 72), padding_mobile: sides(48, 20),
    flex_direction: 'row', flex_direction_mobile: 'column', flex_justify_content: 'space-between', flex_align_items: 'center', flex_align_items_mobile: 'flex-start', flex_gap: gap(24) }, [
    logo('fd-footer-logo'),
    text('fd-footer-address', 'Footer / Address', { hug: true }),
    text('fd-footer-note', 'Footer / Note', { hug: true }),
  ]),
];
process.stdout.write(library ? `${JSON.stringify(page)}\n`
  : `${JSON.stringify({ content: page, page_settings: { template: 'elementor_canvas', hide_title: 'yes' }, version: '0.4', title: 'Crosslace', type: 'page' }, null, 1)}\n`);
