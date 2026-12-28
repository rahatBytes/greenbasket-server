import type { Types } from 'mongoose';
import { Product } from '../modules/product/product.model.js';

export async function restockOrderItems(
  items: { productId: Types.ObjectId; quantity: number }[]
) {
  const bulk = items.map((item) => ({
    updateOne: { filter: { _id: item.productId }, update: { $inc: { stock: item.quantity } } },
  }));
  if (bulk.length > 0) await Product.bulkWrite(bulk);
}
