type ProductQuantity = { productId: string; quantity: number };
type RecipientAllocation = { addressId: string; items: readonly ProductQuantity[] };

export function getOrderAllocationError(
  cartItems: readonly ProductQuantity[],
  recipients: readonly RecipientAllocation[],
) {
  const expected = new Map<string, number>();
  for (const item of cartItems) {
    if (expected.has(item.productId)) return "Cada produto deve aparecer uma única vez no carrinho.";
    expected.set(item.productId, item.quantity);
  }

  const addressIds = new Set<string>();
  const allocated = new Map<string, number>();
  for (const recipient of recipients) {
    if (addressIds.has(recipient.addressId)) return "Cada destinatário deve usar um endereço diferente.";
    addressIds.add(recipient.addressId);
    const recipientProductIds = new Set<string>();
    for (const item of recipient.items) {
      if (recipientProductIds.has(item.productId)) return "Cada produto deve aparecer uma única vez por destinatário.";
      recipientProductIds.add(item.productId);
      allocated.set(item.productId, (allocated.get(item.productId) ?? 0) + item.quantity);
    }
  }

  if (expected.size !== allocated.size || Array.from(expected).some(
    ([productId, quantity]) => allocated.get(productId) !== quantity,
  )) {
    return "Distribua todos os produtos e quantidades do carrinho entre os destinatários.";
  }
  return null;
}
