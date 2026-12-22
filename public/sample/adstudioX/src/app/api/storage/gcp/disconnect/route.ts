import { disconnectController } from "@/Backend/Storage/GCP";

export async function DELETE() {
  return disconnectController();
}
