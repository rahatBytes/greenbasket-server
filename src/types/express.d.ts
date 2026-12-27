import type { HydratedDocument } from 'mongoose';
import type { IUser } from '../modules/user/user.model';
import type { IStore } from '../modules/store/store.model';

declare global {
  namespace Express {
    interface Request {
      user?: HydratedDocument<IUser>;
      store?: HydratedDocument<IStore>;
      authUser?: {
        id: string;
        email: string;
        name: string;
        image?: string | null | undefined;
      };
    }
  }
}

export {};
