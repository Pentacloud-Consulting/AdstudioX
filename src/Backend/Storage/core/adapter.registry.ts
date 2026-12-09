import type {
  AdapterFactoryContext,
  StorageAdapter,
  StorageAdapterFactory,
  StorageProvider,
} from "./storage.types";
import { StorageError } from "./storage.types";

class StorageAdapterRegistry {
  private readonly factories = new Map<StorageProvider, StorageAdapterFactory>();

  public register(
    provider: StorageProvider,
    factory: StorageAdapterFactory
  ): void {
    this.factories.set(provider, factory);
  }

  public has(provider: StorageProvider): boolean {
    return this.factories.has(provider);
  }

  public listProviders(): StorageProvider[] {
    return Array.from(this.factories.keys());
  }

  public async create(ctx: AdapterFactoryContext): Promise<StorageAdapter> {
    const factory = this.factories.get(ctx.provider);
    if (!factory) {
      throw new StorageError({
        code: "INVALID_CONFIG",
        provider: ctx.provider,
        message: `No adapter registered for storage provider "${ctx.provider}".`,
      });
    }
    return factory(ctx);
  }
}

export const adapterRegistry = new StorageAdapterRegistry();
