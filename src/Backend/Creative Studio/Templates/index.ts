export type {
  CreativeChannel,
  AspectRatioPreset,
  CreativeTemplateRecord,
  CreateTemplateInput,
} from "./templates.types";

export { CHANNEL_ASPECT_PRESETS } from "./templates.types";

export {
  listTemplates,
  createTemplate,
  deleteTemplate,
} from "./templates.service";
