const layer = document.createElement('div');
layer.className = 'highlight';

const shown = (node: Node) => {
  const parent = node.parentElement;
  return (
    !!parent &&
    !!node.textContent?.trim() &&
    getComputedStyle(parent).userSelect !== 'none' &&
    parent.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  );
};

const draw = () => {
  const selection = getSelection();
  const boxes: DOMRect[] = [];

  for (let i = 0; i < (selection?.rangeCount ?? 0); i++) {
    const range = selection?.getRangeAt(i);
    if (!range || range.collapsed) continue;

    const root = range.commonAncestorContainer;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = root.nodeType === Node.TEXT_NODE ? root : walker.nextNode(); node; node = walker.nextNode()) {
      if (!range.intersectsNode(node) || !shown(node)) continue;
      const part = new Range();
      part.selectNodeContents(node);
      if (node === range.startContainer) part.setStart(node, range.startOffset);
      if (node === range.endContainer) part.setEnd(node, range.endOffset);
      boxes.push(...part.getClientRects());
    }
  }

  const lines: DOMRect[] = [];
  for (const box of boxes) {
    const last = lines.at(-1);
    if (!box.width) continue;
    if (last && Math.abs(last.top - box.top) < 1 && box.left <= last.right + 1) {
      last.width = Math.max(last.right, box.right) - last.left;
    } else {
      lines.push(DOMRect.fromRect(box));
    }
  }

  layer.replaceChildren(
    ...lines.map((line) => {
      const box = document.createElement('span');
      box.style.cssText = `left:${line.left + scrollX}px;top:${line.top + scrollY}px;width:${line.width}px;height:${line.height}px`;
      return box;
    }),
  );
  if (!layer.isConnected) document.body.append(layer);
};

document.addEventListener('selectionchange', draw);
addEventListener('resize', draw);
