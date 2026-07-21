import type { CanvasNode } from "@/features/generation/types";

export function canMoveCanvasNodeUp(nodes: CanvasNode[], nodeId: string) {
  const index = nodes.findIndex((node) => node.id === nodeId);
  return index >= 0 && index < nodes.length - 1;
}

export function canMoveCanvasNodeDown(nodes: CanvasNode[], nodeId: string) {
  return nodes.findIndex((node) => node.id === nodeId) > 0;
}

export function moveCanvasNodeOneLayerUp(nodes: CanvasNode[], nodeId: string) {
  const index = nodes.findIndex((node) => node.id === nodeId);
  if (index < 0 || index >= nodes.length - 1) {
    return nodes;
  }

  const nextNodes = [...nodes];
  [nextNodes[index], nextNodes[index + 1]] = [
    nextNodes[index + 1],
    nextNodes[index]
  ];
  return nextNodes;
}

export function moveCanvasNodeOneLayerDown(nodes: CanvasNode[], nodeId: string) {
  const index = nodes.findIndex((node) => node.id === nodeId);
  if (index <= 0) {
    return nodes;
  }

  const nextNodes = [...nodes];
  [nextNodes[index - 1], nextNodes[index]] = [
    nextNodes[index],
    nextNodes[index - 1]
  ];
  return nextNodes;
}

export function moveCanvasNodeToTop(nodes: CanvasNode[], nodeId: string) {
  const index = nodes.findIndex((node) => node.id === nodeId);
  if (index < 0 || index === nodes.length - 1) {
    return nodes;
  }

  const nextNodes = [...nodes];
  const [node] = nextNodes.splice(index, 1);
  nextNodes.push(node);
  return nextNodes;
}

export function moveCanvasNodeToBottom(nodes: CanvasNode[], nodeId: string) {
  const index = nodes.findIndex((node) => node.id === nodeId);
  if (index <= 0) {
    return nodes;
  }

  const nextNodes = [...nodes];
  const [node] = nextNodes.splice(index, 1);
  nextNodes.unshift(node);
  return nextNodes;
}
