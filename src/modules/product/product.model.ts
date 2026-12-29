import mongoose, { Schema, model, type Model, type Types } from 'mongoose';
import { CATEGORIES } from '../../config/constants.js';

export type ProductCategory = (typeof CATEGORIES)[number];

export interface IProduct {
  name: string;
  description?: string;
  category: ProductCategory;
  storeId: Types.ObjectId;
  storeName: string;
  image: string;
  unit: string;
  regularPrice: number;
  discountedPrice?: number | null;
  stock: number;
  isFeatured: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const productSchema = new Schema<IProduct>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 2000 },
    category: { type: String, enum: CATEGORIES, required: true },
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', required: true },
    storeName: { type: String, required: true, trim: true },
    image: { type: String, required: true, trim: true },
    unit: { type: String, required: true, trim: true, maxlength: 20 },
    regularPrice: { type: Number, required: true, min: 0 },
    discountedPrice: { type: Number, min: 0, default: null },
    stock: { type: Number, required: true, min: 0, default: 0 },
    isFeatured: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

productSchema
  .virtual('discountPercent')
  .get(function (this: IProduct): number {
    if (
      this.discountedPrice == null ||
      this.discountedPrice >= this.regularPrice ||
      this.regularPrice <= 0
    ) {
      return 0;
    }
    return Math.round(((this.regularPrice - this.discountedPrice) / this.regularPrice) * 100);
  });

productSchema.virtual('isSpecialOffer').get(function (this: IProduct): boolean {
  return this.discountedPrice != null && this.discountedPrice < this.regularPrice;
});

productSchema.index({ storeId: 1, isActive: 1, category: 1 });
productSchema.index({ isActive: 1, storeId: 1, category: 1, createdAt: -1 });
productSchema.index({ isActive: 1, storeId: 1, isFeatured: 1, createdAt: -1 });
productSchema.index({ isActive: 1, storeId: 1, createdAt: -1 });
productSchema.index({ isActive: 1, storeId: 1, name: 1 });
productSchema.index({ name: 'text', description: 'text' });

export const Product: Model<IProduct> =
  (mongoose.models.Product as Model<IProduct> | undefined) ?? model<IProduct>('Product', productSchema);

export default Product;
