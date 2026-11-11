// Independent build layout contract: management follows the main application.
export function appendOwnerControls(layout) {
  const slot='{children}</body>';
  if (layout.split(slot).length!==2 || layout.includes("import OwnerControls")) throw Error('INDEPENDENT_LAYOUT_SLOT_MISMATCH');
  return "import OwnerControls from '@/independent/OwnerControls';\n"+layout.replace(slot,'{children}<OwnerControls/></body>');
}
