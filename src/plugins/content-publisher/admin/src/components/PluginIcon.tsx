// The plugin's logo (logo-mono.svg): a box with an arrow pointing up and out.
//
// The logo is drawn with stroked lines, but Strapi's menu colours its icons by setting
// `fill` on every path (on hover and when active), which would fill a stroked line in
// as a solid shape. So the strokes are converted to filled outlines here: one rounded
// bar per straight line and one curved band per corner, all on the logo's 512 grid. The
// viewBox crops close to the drawing (it fills 94%), so it doesn't look smaller than
// Strapi's own menu icons, whose solid shapes fill 81-87% of theirs.
//
// 16x16 default size and `currentColor`, like @strapi/icons, so the menu sizes it and
// it follows the active/hover colour in both themes.
const PluginIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="48 68 416 416"
    width="16"
    height="16"
    fill="currentColor"
    aria-hidden="true"
  >
    <path d="M272 120L128 120A20 20 0 0 1 128 80L272 80A20 20 0 0 1 272 120ZM60 148A68 68 0 0 1 128 80L128 120A28 28 0 0 0 100 148ZM100 148L100 404A20 20 0 0 1 60 404L60 148A20 20 0 0 1 100 148ZM128 472A68 68 0 0 1 60 404L100 404A28 28 0 0 0 128 432ZM128 432L384 432A20 20 0 0 1 384 472L128 472A20 20 0 0 1 128 432ZM452 404A68 68 0 0 1 384 472L384 432A28 28 0 0 0 412 404ZM412 404L412 260A20 20 0 0 1 452 260L452 404A20 20 0 0 1 412 404ZM160 304L304 304A20 20 0 0 1 304 344L160 344A20 20 0 0 1 160 304ZM160 368L256 368A20 20 0 0 1 256 408L160 408A20 20 0 0 1 160 368ZM336 80L432 80A20 20 0 0 1 432 120L336 120A20 20 0 0 1 336 80ZM452 100L452 196A20 20 0 0 1 412 196L412 100A20 20 0 0 1 452 100ZM446.14 114.14L286.14 274.14A20 20 0 0 1 257.86 245.86L417.86 85.86A20 20 0 0 1 446.14 114.14Z" />
  </svg>
);

export { PluginIcon };
