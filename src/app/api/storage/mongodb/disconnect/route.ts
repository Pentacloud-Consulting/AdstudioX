import { disconnectController } from "@/Backend/Storage/MongoDB";

export async function DELETE() {
  return disconnectController();
}
