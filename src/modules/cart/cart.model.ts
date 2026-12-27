import mongoose, { Schema, model, type Model, type Types } from 'mongoose';

export interface ICartItem {
  productId: Types.ObjectId;
  storeId: Types.ObjectId;
  quantity: number;
}

export interface ICart {
  userId: string;
  items: ICartItem[];
  createdAt: Date;
  updatedAt: Date;
}

const cartItemSchema = new Schema<ICartItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', required: true },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const cartSchema = new Schema<ICart>(
  {
    userId: { type: String, required: true, unique: true },
    items: { type: [cartItemSchema], default: [] },
  },
  { timestamps: true }
);

export const Cart: Model<ICart> =
  (mongoose.models.Cart as Model<ICart> | undefined) ?? model<ICart>('Cart', cartSchema);

export default Cart;
