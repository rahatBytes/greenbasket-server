import mongoose, { Schema, model, type Model, type Types } from 'mongoose';

export interface IOffer {
  title: string;
  description?: string;
  badgeText?: string;
  startsAt: Date;
  endsAt: Date;
  productIds: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const offerSchema = new Schema<IOffer>(
  {
    title: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 300 },
    badgeText: { type: String, trim: true, maxlength: 60 },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    productIds: [{ type: Schema.Types.ObjectId, ref: 'Product', required: true }],
  },
  { timestamps: true }
);

export const Offer: Model<IOffer> =
  (mongoose.models.Offer as Model<IOffer> | undefined) ?? model<IOffer>('Offer', offerSchema);

export default Offer;
