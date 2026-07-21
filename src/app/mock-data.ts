import type { ModelProvider } from "@/features/generation/types";
import type {
  InspirationAsset,
  InspirationCapture,
  InspirationFolder,
  InspirationTag,
  InspirationVisualSearchMetadata
} from "@/features/inspiration/types";
import type { GeneratedProject } from "@/features/projects/types";

export const modelProviders: ModelProvider[] = [
  {
    id: "openai-gpt-image2",
    name: "GPT image2",
    type: "openai",
    enabled: true,
    protocol: "openai_images",
    defaultModel: "gpt-image-2",
    capabilities: {
      textToImage: true,
      imageToImage: true,
      multiReference: true,
      multiOutput: false,
      maskEdit: true,
      canvasAiActions: {
        removeBackground: true,
        upscale: true,
        expand: true,
        erase: true,
        fusion: true,
        maxInputBytes: 50 * 1024 * 1024,
        maxMaskBytes: 10 * 1024 * 1024,
        maxExpandWidth: 4096,
        maxExpandHeight: 4096,
        maxFusionImages: 8,
        supportedInputFormats: ["png", "webp", "jpg", "jpeg"],
        supportedMaskFormats: ["png"],
        supportedOutputFormats: ["png", "webp"],
        upscaleScales: [2, 4]
      },
      supportedSizes: ["1024x1024", "1024x1536", "1536x1024"],
      supportedQualities: ["low", "medium", "high"]
    },
    keyStatus: "missing",
    createdAt: "2026-05-20T08:00:00.000Z",
    updatedAt: "2026-05-20T08:00:00.000Z"
  },
  {
    id: "nano-banana-pro",
    name: "Nano Banana Pro",
    type: "nano-banana",
    enabled: true,
    defaultModel: "nano-banana-pro",
    keyStatus: "missing",
    createdAt: "2026-05-20T08:00:00.000Z",
    updatedAt: "2026-05-20T08:00:00.000Z"
  },
  {
    id: "nano-banana-2",
    name: "Nano Banana 2",
    type: "nano-banana",
    enabled: false,
    defaultModel: "nano-banana-2",
    keyStatus: "missing",
    createdAt: "2026-05-20T08:00:00.000Z",
    updatedAt: "2026-05-20T08:00:00.000Z"
  },
  {
    id: "midjourney",
    name: "Midjourney",
    type: "midjourney",
    enabled: false,
    defaultModel: "midjourney-v7",
    keyStatus: "missing",
    createdAt: "2026-05-20T08:00:00.000Z",
    updatedAt: "2026-05-20T08:00:00.000Z"
  },
  {
    id: "design-agent",
    name: "Design",
    type: "custom",
    enabled: true,
    defaultModel: "image2-design-agent",
    keyStatus: "missing",
    createdAt: "2026-05-20T08:00:00.000Z",
    updatedAt: "2026-05-20T08:00:00.000Z"
  },
  {
    id: "branding-agent",
    name: "Branding",
    type: "custom",
    enabled: true,
    defaultModel: "image2-branding-agent",
    keyStatus: "missing",
    createdAt: "2026-05-20T08:00:00.000Z",
    updatedAt: "2026-05-20T08:00:00.000Z"
  }
];

export const generatedProjects: GeneratedProject[] = [
  {
    id: "project-editorial-campaign",
    name: "夏季新品视觉方向",
    coverAssetIds: ["asset-1", "asset-2", "asset-3", "asset-4"],
    generationIds: ["generation-1"],
    inspirationAssetIds: ["inspiration-1"],
    canvasId: "canvas-1",
    createdAt: "2026-05-18T08:00:00.000Z",
    updatedAt: "2026-05-23T09:30:00.000Z",
    generatedImages: [
      {
        id: "asset-1",
        url: "/mock-inspiration/packaging-01.jpg",
        width: 900,
        height: 600,
        prompt: "夏季新品视觉方向，电商主图和清爽品牌色块",
        providerId: "openai-gpt-image2",
        createdAt: "2026-05-23T09:30:00.000Z",
        aiGenerated: true
      },
      {
        id: "asset-2",
        url: "/mock-inspiration/product-01.jpg",
        width: 900,
        height: 600,
        prompt: "黑色产品摄影，干净留白和商业光感",
        providerId: "openai-gpt-image2",
        createdAt: "2026-05-23T09:24:00.000Z",
        aiGenerated: true
      },
      {
        id: "asset-3",
        url: "/mock-inspiration/abstract-05.jpg",
        width: 900,
        height: 506,
        prompt: "蓝色极简空间背景，适合产品合成",
        providerId: "design-agent",
        createdAt: "2026-05-23T09:12:00.000Z",
        aiGenerated: true
      },
      {
        id: "asset-4",
        url: "/mock-inspiration/color-01.jpg",
        width: 900,
        height: 1270,
        prompt: "柔和彩色纸张构成，品牌 moodboard",
        providerId: "design-agent",
        createdAt: "2026-05-23T09:02:00.000Z",
        aiGenerated: true
      }
    ]
  },
  {
    id: "project-ui-kit",
    name: "订阅页 UI 灵感整理",
    coverAssetIds: ["asset-5", "asset-6", "asset-7"],
    generationIds: ["generation-2"],
    inspirationAssetIds: ["inspiration-2"],
    canvasId: "canvas-2",
    createdAt: "2026-05-17T08:00:00.000Z",
    updatedAt: "2026-05-22T14:12:00.000Z",
    generatedImages: [
      {
        id: "asset-5",
        url: "/mock-inspiration/screen-01.jpg",
        width: 900,
        height: 600,
        prompt: "订阅页后台数据区域，蓝色 SaaS 组件",
        providerId: "openai-gpt-image2",
        createdAt: "2026-05-22T14:12:00.000Z",
        aiGenerated: true
      },
      {
        id: "asset-6",
        url: "/mock-inspiration/laptop-01.jpg",
        width: 900,
        height: 599,
        prompt: "网页产品工作台界面，清晰模块层级",
        providerId: "design-agent",
        createdAt: "2026-05-22T13:48:00.000Z",
        aiGenerated: true
      },
      {
        id: "asset-7",
        url: "/mock-inspiration/design-desk-01.jpg",
        width: 900,
        height: 600,
        prompt: "手绘线框设计流程，订阅页信息结构",
        providerId: "design-agent",
        createdAt: "2026-05-22T13:30:00.000Z",
        aiGenerated: true
      }
    ]
  },
  {
    id: "project-brand-system",
    name: "咖啡品牌包装提案",
    coverAssetIds: ["asset-9", "asset-10"],
    generationIds: ["generation-3"],
    inspirationAssetIds: ["inspiration-3"],
    canvasId: "canvas-3",
    createdAt: "2026-05-16T08:00:00.000Z",
    updatedAt: "2026-05-20T11:08:00.000Z",
    generatedImages: [
      {
        id: "asset-9",
        url: "/mock-inspiration/poster-01.jpg",
        width: 900,
        height: 600,
        prompt: "咖啡品牌活动海报，暖色字体排版",
        providerId: "branding-agent",
        createdAt: "2026-05-20T11:08:00.000Z",
        aiGenerated: true
      },
      {
        id: "asset-10",
        url: "/mock-inspiration/texture-01.jpg",
        width: 900,
        height: 1350,
        prompt: "咖啡包装纹理背景，高饱和颗粒细节",
        providerId: "branding-agent",
        createdAt: "2026-05-20T10:52:00.000Z",
        aiGenerated: true
      }
    ]
  },
  {
    id: "project-avatar-sketch",
    name: "头像系列草稿",
    coverAssetIds: ["asset-13"],
    generationIds: ["generation-4"],
    inspirationAssetIds: [],
    canvasId: "canvas-4",
    createdAt: "2026-05-15T08:00:00.000Z",
    updatedAt: "2026-05-19T18:06:00.000Z",
    generatedImages: [
      {
        id: "asset-13",
        url: "/mock-inspiration/fashion-01.jpg",
        width: 900,
        height: 600,
        prompt: "头像系列草稿，零售造型与人物视觉方向",
        providerId: "openai-gpt-image2",
        createdAt: "2026-05-19T18:06:00.000Z",
        aiGenerated: true
      }
    ]
  },
  {
    id: "project-empty-sketch",
    name: "包装留白构思",
    coverAssetIds: [],
    generationIds: [],
    inspirationAssetIds: [],
    canvasId: "canvas-5",
    createdAt: "2026-05-14T08:00:00.000Z",
    updatedAt: "2026-05-18T10:04:00.000Z",
    generatedImages: []
  }
];

export const inspirationCaptures: InspirationCapture[] = [
  {
    id: "capture-1",
    title: "极简品牌落版",
    source: "behance.net",
    category: "品牌设计",
    capturedAtLabel: "12 分钟前",
    swatch: "#e8ecef",
    status: "saved"
  },
  {
    id: "capture-2",
    title: "产品详情页图组",
    source: "dribbble.com",
    category: "UI 灵感",
    capturedAtLabel: "38 分钟前",
    swatch: "#edf0e9",
    status: "review_pending"
  },
  {
    id: "capture-3",
    title: "海报字体参考",
    source: "pinterest.com",
    category: "视觉素材",
    capturedAtLabel: "今天 16:20",
    swatch: "#eee8dc",
    status: "saved"
  },
  {
    id: "capture-4",
    title: "生成图构图参考",
    source: "figma.com",
    category: "总采集",
    capturedAtLabel: "今天 14:05",
    swatch: "#e5eaf0",
    status: "saved"
  }
];

const sharedTags: Record<string, InspirationTag> = {
  blue: { id: "tag-blue", label: "蓝色", source: "ai", color: "#4a90d9" },
  noise: { id: "tag-noise", label: "噪点风格", source: "ai" },
  c4d: { id: "tag-c4d", label: "C4D渲染", source: "ai" },
  illustration: { id: "tag-illustration", label: "插画", source: "ai" },
  branding: { id: "tag-branding", label: "品牌视觉", source: "ai" },
  ui: { id: "tag-ui", label: "UI灵感", source: "ai" },
  poster: { id: "tag-poster", label: "海报", source: "ai" },
  softLight: { id: "tag-soft-light", label: "柔和光照", source: "ai" },
  product: { id: "tag-product", label: "产品图", source: "ai" },
  typography: { id: "tag-typography", label: "字体排版", source: "user" },
  material: { id: "tag-material", label: "材质参考", source: "ai" },
  layout: { id: "tag-layout", label: "版式", source: "user" },
  portrait: { id: "tag-portrait", label: "人像", source: "ai" },
  naturalLight: { id: "tag-natural-light", label: "自然光", source: "ai" },
  lifestyle: { id: "tag-lifestyle", label: "生活方式", source: "ai" },
  packaging: { id: "tag-packaging", label: "包装", source: "ai" },
  texture: { id: "tag-texture", label: "纹理", source: "ai" },
  interior: { id: "tag-interior", label: "室内空间", source: "ai" },
  fashion: { id: "tag-fashion", label: "服装造型", source: "ai" },
  abstract: { id: "tag-abstract", label: "抽象视觉", source: "ai" }
};

type SharedTagId = keyof typeof sharedTags;

type RealAssetSpec = {
  fileName: string;
  title: string;
  width: number;
  height: number;
  folderId: string;
  tagIds: readonly SharedTagId[];
  dominantColors: readonly [string, string, string];
  description: string;
  sourceUrl: string;
  sourceSite: string;
  sourceTitle: string;
};

const now = "2026-05-24T10:30:00.000Z";

export const inspirationFolders: InspirationFolder[] = [
  { id: "all", name: "总采集", system: true, createdAt: now, updatedAt: now },
  {
    id: "brand-design",
    name: "品牌设计",
    system: true,
    createdAt: now,
    updatedAt: now
  },
  {
    id: "visual-assets",
    name: "视觉素材",
    system: true,
    createdAt: now,
    updatedAt: now
  },
  {
    id: "ui-inspiration",
    name: "UI 灵感",
    system: true,
    createdAt: now,
    updatedAt: now
  }
];

const realAssetSpecs = [
  {
    fileName: "abstract-01.jpg",
    title: "蓝紫抽象渐变视觉",
    width: 900,
    height: 675,
    folderId: "visual-assets",
    tagIds: ["abstract", "blue", "noise", "softLight"],
    dominantColors: ["#dbeafe", "#7c3aed", "#111827"],
    description: "抽象渐变、蓝紫色光晕和柔和颗粒背景",
    sourceUrl: "https://unsplash.com/s/photos/abstract-gradient",
    sourceSite: "unsplash.com",
    sourceTitle: "抽象渐变设计参考"
  },
  {
    fileName: "abstract-02.jpg",
    title: "粉橙流体品牌背景",
    width: 900,
    height: 1200,
    folderId: "visual-assets",
    tagIds: ["abstract", "material", "softLight"],
    dominantColors: ["#fbcfe8", "#fb923c", "#0f172a"],
    description: "粉橙流体纹理、柔和色块和品牌背景氛围",
    sourceUrl: "https://unsplash.com/s/photos/fluid-gradient",
    sourceSite: "unsplash.com",
    sourceTitle: "流体渐变背景参考"
  },
  {
    fileName: "abstract-03.jpg",
    title: "绿色科技材质封面",
    width: 900,
    height: 684,
    folderId: "visual-assets",
    tagIds: ["abstract", "material", "product"],
    dominantColors: ["#d1fae5", "#16a34a", "#111827"],
    description: "绿色科技感材质、抽象纹理和封面构图",
    sourceUrl: "https://unsplash.com/s/photos/green-abstract",
    sourceSite: "unsplash.com",
    sourceTitle: "绿色科技材质参考"
  },
  {
    fileName: "poster-01.jpg",
    title: "彩色字体海报排版",
    width: 900,
    height: 600,
    folderId: "brand-design",
    tagIds: ["poster", "typography", "branding"],
    dominantColors: ["#fef3c7", "#fb923c", "#111827"],
    description: "彩色图形海报、大标题排版和强视觉层级",
    sourceUrl: "https://unsplash.com/s/photos/graphic-poster",
    sourceSite: "unsplash.com",
    sourceTitle: "图形海报排版参考"
  },
  {
    fileName: "render-01.jpg",
    title: "暗色 3D 渲染构图",
    width: 900,
    height: 1200,
    folderId: "visual-assets",
    tagIds: ["c4d", "abstract", "softLight"],
    dominantColors: ["#0f172a", "#60a5fa", "#e0f2fe"],
    description: "暗色 3D 渲染、发光主体和空间景深",
    sourceUrl: "https://unsplash.com/s/photos/3d-render",
    sourceSite: "unsplash.com",
    sourceTitle: "3D 渲染视觉参考"
  },
  {
    fileName: "texture-01.jpg",
    title: "高饱和纹理素材",
    width: 900,
    height: 1350,
    folderId: "visual-assets",
    tagIds: ["texture", "material", "noise"],
    dominantColors: ["#f97316", "#facc15", "#111827"],
    description: "高饱和纹理、颗粒细节和可裁切背景素材",
    sourceUrl: "https://unsplash.com/s/photos/color-texture",
    sourceSite: "unsplash.com",
    sourceTitle: "高饱和纹理素材"
  },
  {
    fileName: "graphic-01.jpg",
    title: "蓝色实验图形海报",
    width: 900,
    height: 600,
    folderId: "brand-design",
    tagIds: ["poster", "blue", "layout"],
    dominantColors: ["#bfdbfe", "#2563eb", "#0f172a"],
    description: "蓝色实验图形、几何构成和海报版式",
    sourceUrl: "https://unsplash.com/s/photos/graphic-design",
    sourceSite: "unsplash.com",
    sourceTitle: "实验图形海报参考"
  },
  {
    fileName: "abstract-06.jpg",
    title: "冷调渐变封面图",
    width: 900,
    height: 684,
    folderId: "visual-assets",
    tagIds: ["blue", "abstract", "softLight"],
    dominantColors: ["#dbeafe", "#38bdf8", "#0f172a"],
    description: "冷调渐变背景、柔和光感和封面主视觉",
    sourceUrl: "https://unsplash.com/s/photos/blue-gradient",
    sourceSite: "unsplash.com",
    sourceTitle: "冷调渐变封面参考"
  },
  {
    fileName: "material-01.jpg",
    title: "银色金属材质参考",
    width: 900,
    height: 506,
    folderId: "visual-assets",
    tagIds: ["material", "texture", "product"],
    dominantColors: ["#f4f4f5", "#a1a1aa", "#27272a"],
    description: "银色金属表面、反射高光和材质细节",
    sourceUrl: "https://unsplash.com/s/photos/metal-texture",
    sourceSite: "unsplash.com",
    sourceTitle: "银色金属材质参考"
  },
  {
    fileName: "abstract-04.jpg",
    title: "橙粉抽象艺术画面",
    width: 900,
    height: 1350,
    folderId: "visual-assets",
    tagIds: ["abstract", "illustration", "softLight"],
    dominantColors: ["#ffedd5", "#fb7185", "#7c2d12"],
    description: "橙粉抽象艺术画面、柔和曲线和装饰构图",
    sourceUrl: "https://unsplash.com/s/photos/abstract-art",
    sourceSite: "unsplash.com",
    sourceTitle: "橙粉抽象艺术参考"
  },
  {
    fileName: "abstract-05.jpg",
    title: "蓝色极简空间背景",
    width: 900,
    height: 506,
    folderId: "visual-assets",
    tagIds: ["blue", "abstract", "layout"],
    dominantColors: ["#e0f2fe", "#0284c7", "#0f172a"],
    description: "蓝色极简空间、干净留白和横向背景构图",
    sourceUrl: "https://unsplash.com/s/photos/minimal-blue",
    sourceSite: "unsplash.com",
    sourceTitle: "蓝色极简空间参考"
  },
  {
    fileName: "abstract-06.jpg",
    title: "多彩品牌色块构成",
    width: 900,
    height: 684,
    folderId: "brand-design",
    tagIds: ["branding", "layout", "abstract"],
    dominantColors: ["#fde68a", "#22c55e", "#1f2937"],
    description: "多彩品牌色块、抽象构成和视觉系统感",
    sourceUrl: "https://unsplash.com/s/photos/color-block-design",
    sourceSite: "unsplash.com",
    sourceTitle: "品牌色块构成参考"
  },
  {
    fileName: "interior-01.jpg",
    title: "自然光室内生活方式",
    width: 900,
    height: 1350,
    folderId: "brand-design",
    tagIds: ["interior", "lifestyle", "naturalLight"],
    dominantColors: ["#f5f5f4", "#78716c", "#292524"],
    description: "自然光室内空间、生活方式氛围和温暖材质",
    sourceUrl: "https://unsplash.com/s/photos/interior-design",
    sourceSite: "unsplash.com",
    sourceTitle: "室内生活方式参考"
  },
  {
    fileName: "workspace-01.jpg",
    title: "创意工作室场景",
    width: 900,
    height: 601,
    folderId: "brand-design",
    tagIds: ["lifestyle", "interior", "branding"],
    dominantColors: ["#f8fafc", "#94a3b8", "#111827"],
    description: "创意工作室、桌面设备和品牌工作流场景",
    sourceUrl: "https://unsplash.com/s/photos/creative-studio",
    sourceSite: "unsplash.com",
    sourceTitle: "创意工作室场景参考"
  },
  {
    fileName: "architecture-01.jpg",
    title: "建筑几何线条参考",
    width: 900,
    height: 1148,
    folderId: "visual-assets",
    tagIds: ["layout", "material", "abstract"],
    dominantColors: ["#e5e7eb", "#64748b", "#111827"],
    description: "建筑几何线条、透视结构和冷静空间感",
    sourceUrl: "https://unsplash.com/s/photos/architecture-lines",
    sourceSite: "unsplash.com",
    sourceTitle: "建筑几何线条参考"
  },
  {
    fileName: "laptop-01.jpg",
    title: "网页产品工作台界面",
    width: 900,
    height: 599,
    folderId: "ui-inspiration",
    tagIds: ["ui", "layout", "product"],
    dominantColors: ["#e0f2fe", "#0ea5e9", "#18181b"],
    description: "笔记本上的网页产品界面、工作台布局和产品演示场景",
    sourceUrl: "https://unsplash.com/s/photos/web-app-design",
    sourceSite: "unsplash.com",
    sourceTitle: "网页产品工作台参考"
  },
  {
    fileName: "screen-01.jpg",
    title: "SaaS 数据界面参考",
    width: 900,
    height: 600,
    folderId: "ui-inspiration",
    tagIds: ["ui", "layout", "blue"],
    dominantColors: ["#dbeafe", "#2563eb", "#0f172a"],
    description: "SaaS 数据界面、蓝色控件和清晰模块层级",
    sourceUrl: "https://unsplash.com/s/photos/software-dashboard",
    sourceSite: "unsplash.com",
    sourceTitle: "SaaS 数据界面参考"
  },
  {
    fileName: "desk-01.jpg",
    title: "设计桌面素材整理",
    width: 900,
    height: 600,
    folderId: "brand-design",
    tagIds: ["lifestyle", "layout", "material"],
    dominantColors: ["#f8fafc", "#d4d4d8", "#27272a"],
    description: "设计桌面、纸张工具和素材整理场景",
    sourceUrl: "https://unsplash.com/s/photos/design-desk",
    sourceSite: "unsplash.com",
    sourceTitle: "设计桌面素材参考"
  },
  {
    fileName: "code-01.jpg",
    title: "深色代码编辑器界面",
    width: 900,
    height: 601,
    folderId: "ui-inspiration",
    tagIds: ["ui", "blue", "layout"],
    dominantColors: ["#020617", "#38bdf8", "#e2e8f0"],
    description: "深色代码编辑器、蓝色语法高亮和开发工具界面",
    sourceUrl: "https://unsplash.com/s/photos/code-editor",
    sourceSite: "unsplash.com",
    sourceTitle: "代码编辑器界面参考"
  },
  {
    fileName: "design-desk-01.jpg",
    title: "手绘线框设计流程",
    width: 900,
    height: 600,
    folderId: "ui-inspiration",
    tagIds: ["ui", "layout", "naturalLight"],
    dominantColors: ["#f8fafc", "#94a3b8", "#111827"],
    description: "手绘线框、设计流程草图和产品规划桌面",
    sourceUrl: "https://unsplash.com/s/photos/wireframe-sketch",
    sourceSite: "unsplash.com",
    sourceTitle: "手绘线框流程参考"
  },
  {
    fileName: "color-01.jpg",
    title: "柔和彩色纸张构成",
    width: 900,
    height: 1270,
    folderId: "brand-design",
    tagIds: ["branding", "material", "layout"],
    dominantColors: ["#fde68a", "#f9a8d4", "#93c5fd"],
    description: "柔和彩色纸张、品牌色板和轻盈构成",
    sourceUrl: "https://unsplash.com/s/photos/color-paper",
    sourceSite: "unsplash.com",
    sourceTitle: "彩色纸张品牌参考"
  },
  {
    fileName: "packaging-01.jpg",
    title: "运动鞋电商产品主图",
    width: 900,
    height: 600,
    folderId: "brand-design",
    tagIds: ["product", "branding", "layout"],
    dominantColors: ["#f97316", "#111827", "#f8fafc"],
    description: "运动鞋产品摄影、强对比背景和电商主图构图",
    sourceUrl: "https://unsplash.com/s/photos/sneaker-product",
    sourceSite: "unsplash.com",
    sourceTitle: "运动鞋产品主图参考"
  },
  {
    fileName: "product-01.jpg",
    title: "黑色耳机产品摄影",
    width: 900,
    height: 600,
    folderId: "visual-assets",
    tagIds: ["product", "material", "softLight"],
    dominantColors: ["#111827", "#9ca3af", "#f8fafc"],
    description: "黑色耳机产品、干净背景和柔和商业摄影光线",
    sourceUrl: "https://unsplash.com/s/photos/headphones-product",
    sourceSite: "unsplash.com",
    sourceTitle: "耳机产品摄影参考"
  },
  {
    fileName: "fashion-01.jpg",
    title: "零售服装陈列视觉",
    width: 900,
    height: 600,
    folderId: "brand-design",
    tagIds: ["fashion", "lifestyle", "branding"],
    dominantColors: ["#f5f5f4", "#ef4444", "#111827"],
    description: "服装零售陈列、生活方式消费场景和品牌色彩",
    sourceUrl: "https://unsplash.com/s/photos/fashion-retail",
    sourceSite: "unsplash.com",
    sourceTitle: "服装零售视觉参考"
  }
] as const satisfies readonly RealAssetSpec[];

const visualSearchPresets: Record<
  string,
  Omit<InspirationVisualSearchMetadata, "indexedAt" | "indexVersion">
> = {
  "abstract-01.jpg": {
    caption: "蓝紫色抽象渐变背景，柔和光晕和颗粒质感，适合作为科技视觉封面。",
    objects: [
      { label: "abstract background", confidence: 0.9 },
      { label: "gradient", confidence: 0.88 }
    ],
    sceneLabels: ["abstract visual", "gradient cover", "blue purple background"],
    ocrText: "",
    semanticKeywords: ["抽象", "蓝紫渐变", "封面", "科技背景", "视觉素材"]
  },
  "abstract-02.jpg": {
    caption: "粉橙流体渐变背景，柔和材质和品牌氛围视觉。",
    objects: [
      { label: "fluid texture", confidence: 0.87 },
      { label: "gradient", confidence: 0.84 }
    ],
    sceneLabels: ["brand background", "fluid gradient", "warm abstract"],
    ocrText: "",
    semanticKeywords: ["粉橙", "流体", "品牌背景", "抽象", "材质"]
  },
  "abstract-03.jpg": {
    caption: "绿色科技感材质封面，抽象纹理与产品合成背景。",
    objects: [
      { label: "material texture", confidence: 0.86 },
      { label: "cover background", confidence: 0.8 }
    ],
    sceneLabels: ["technology cover", "green abstract", "product background"],
    ocrText: "",
    semanticKeywords: ["绿色", "科技", "材质", "封面", "产品背景"]
  },
  "poster-01.jpg": {
    caption: "黄色和橙色主视觉海报，包含大标题排版和彩色图形元素。",
    objects: [
      { label: "poster", confidence: 0.94 },
      { label: "text", confidence: 0.9 },
      { label: "graphic design", confidence: 0.86 }
    ],
    sceneLabels: ["yellow poster", "campaign poster", "typography layout"],
    ocrText: "poster title campaign",
    semanticKeywords: ["黄色海报", "海报", "字体", "排版", "宣传图", "品牌视觉"]
  },
  "render-01.jpg": {
    caption: "暗色 3D 渲染构图，发光主体和空间景深效果。",
    objects: [
      { label: "3d object", confidence: 0.86 },
      { label: "glowing shape", confidence: 0.8 }
    ],
    sceneLabels: ["3d render", "dark composition", "cinematic visual"],
    ocrText: "",
    semanticKeywords: ["3D", "渲染", "暗色", "发光", "空间"]
  },
  "texture-01.jpg": {
    caption: "橙黄色高饱和纹理素材，颗粒细节明显，可用于海报背景。",
    objects: [
      { label: "texture", confidence: 0.91 },
      { label: "yellow surface", confidence: 0.72 }
    ],
    sceneLabels: ["yellow texture", "poster background", "material reference"],
    ocrText: "",
    semanticKeywords: ["黄色", "纹理", "材质", "海报背景", "高饱和"]
  },
  "graphic-01.jpg": {
    caption: "蓝色实验图形海报，几何图形和现代版式构成。",
    objects: [
      { label: "poster", confidence: 0.9 },
      { label: "geometric shape", confidence: 0.88 },
      { label: "text", confidence: 0.68 }
    ],
    sceneLabels: ["graphic poster", "blue poster", "editorial layout"],
    ocrText: "graphic poster",
    semanticKeywords: ["海报", "蓝色海报", "图形", "版式", "视觉设计"]
  },
  "abstract-04.jpg": {
    caption: "橙粉抽象插画画面，带有柔和曲线和装饰性艺术构图。",
    objects: [
      { label: "illustration", confidence: 0.82 },
      { label: "abstract art", confidence: 0.86 }
    ],
    sceneLabels: ["abstract illustration", "warm art", "decorative visual"],
    ocrText: "",
    semanticKeywords: ["插画", "橙粉", "抽象艺术", "品牌插画", "装饰"]
  },
  "abstract-05.jpg": {
    caption: "蓝色极简空间背景，留白充足，可用于网页 hero 或产品合成。",
    objects: [
      { label: "minimal background", confidence: 0.88 },
      { label: "space", confidence: 0.72 }
    ],
    sceneLabels: ["website hero", "minimal blue", "product composition"],
    ocrText: "",
    semanticKeywords: ["网页设计", "hero", "蓝色背景", "极简", "产品合成"]
  },
  "abstract-06.jpg": {
    caption: "多彩品牌色块构成或冷调封面渐变，适合品牌视觉系统和封面图。",
    objects: [
      { label: "color blocks", confidence: 0.82 },
      { label: "brand system", confidence: 0.7 }
    ],
    sceneLabels: ["brand identity", "cover visual", "color composition"],
    ocrText: "",
    semanticKeywords: ["品牌", "色块", "封面", "渐变", "视觉系统"]
  },
  "material-01.jpg": {
    caption: "银色金属材质表面，具有反射高光和工业产品质感。",
    objects: [
      { label: "metal texture", confidence: 0.93 },
      { label: "material", confidence: 0.88 }
    ],
    sceneLabels: ["material reference", "silver metal", "product texture"],
    ocrText: "",
    semanticKeywords: ["金属", "银色", "材质", "产品", "反射"]
  },
  "interior-01.jpg": {
    caption: "自然光室内生活方式照片，画面包含真实人物、手部动作和温暖空间。",
    objects: [
      { label: "person", confidence: 0.9 },
      { label: "human", confidence: 0.88 },
      { label: "hand", confidence: 0.8 },
      { label: "interior", confidence: 0.82 }
    ],
    sceneLabels: ["lifestyle photography", "interior", "people scene"],
    ocrText: "",
    semanticKeywords: ["人物", "真人", "生活方式", "室内", "手", "自然光"]
  },
  "workspace-01.jpg": {
    caption: "创意工作室场景，桌面设备、手部操作和团队工作氛围。",
    objects: [
      { label: "person", confidence: 0.82 },
      { label: "hand", confidence: 0.86 },
      { label: "desk", confidence: 0.78 },
      { label: "computer", confidence: 0.7 }
    ],
    sceneLabels: ["creative studio", "workspace", "people working"],
    ocrText: "",
    semanticKeywords: ["人物", "手", "工作室", "桌面", "办公", "团队"]
  },
  "architecture-01.jpg": {
    caption: "建筑几何线条和透视空间，冷静结构感强。",
    objects: [
      { label: "building", confidence: 0.92 },
      { label: "architecture", confidence: 0.94 },
      { label: "lines", confidence: 0.82 }
    ],
    sceneLabels: ["architecture", "geometric structure", "urban space"],
    ocrText: "",
    semanticKeywords: ["建筑", "空间", "几何", "线条", "透视"]
  },
  "laptop-01.jpg": {
    caption: "笔记本电脑上的网页产品工作台界面，包含网页设计、dashboard 和卡片布局。",
    objects: [
      { label: "laptop", confidence: 0.9 },
      { label: "website", confidence: 0.88 },
      { label: "dashboard", confidence: 0.84 },
      { label: "screen", confidence: 0.92 }
    ],
    sceneLabels: ["web design", "web app", "dashboard", "landing page"],
    ocrText: "dashboard web app",
    semanticKeywords: ["网页设计", "网页", "网站", "UI", "工作台", "dashboard", "页面"]
  },
  "screen-01.jpg": {
    caption: "SaaS 数据界面截图，包含蓝色控件、图表模块和产品后台布局。",
    objects: [
      { label: "ui screen", confidence: 0.92 },
      { label: "dashboard", confidence: 0.9 },
      { label: "chart", confidence: 0.76 }
    ],
    sceneLabels: ["ui design", "saas dashboard", "web app"],
    ocrText: "analytics dashboard data",
    semanticKeywords: ["UI", "网页设计", "界面", "SaaS", "数据", "后台", "图表"]
  },
  "desk-01.jpg": {
    caption: "设计桌面素材整理场景，纸张工具和手部整理动作。",
    objects: [
      { label: "hand", confidence: 0.78 },
      { label: "paper", confidence: 0.84 },
      { label: "desk", confidence: 0.86 }
    ],
    sceneLabels: ["design desk", "material organization", "creative workflow"],
    ocrText: "",
    semanticKeywords: ["人物", "手", "桌面", "素材整理", "纸张", "设计流程"]
  },
  "code-01.jpg": {
    caption: "深色代码编辑器界面，包含代码文本、蓝色语法高亮和开发工具 UI。",
    objects: [
      { label: "code editor", confidence: 0.93 },
      { label: "screen", confidence: 0.88 },
      { label: "text", confidence: 0.82 }
    ],
    sceneLabels: ["developer tool", "ui design", "dark interface"],
    ocrText: "function const import code",
    semanticKeywords: ["UI", "界面", "代码", "开发工具", "深色", "网页设计"]
  },
  "design-desk-01.jpg": {
    caption: "手绘线框设计流程，包含页面草图、线框图和产品规划内容。",
    objects: [
      { label: "wireframe", confidence: 0.9 },
      { label: "paper", confidence: 0.84 },
      { label: "hand", confidence: 0.72 }
    ],
    sceneLabels: ["wireframe sketch", "ui planning", "product design"],
    ocrText: "wireframe layout",
    semanticKeywords: ["UI", "线框", "网页设计", "页面", "手绘", "设计流程", "手"]
  },
  "color-01.jpg": {
    caption: "柔和彩色纸张品牌色板构成，适合包装和品牌 moodboard。",
    objects: [
      { label: "paper", confidence: 0.9 },
      { label: "color palette", confidence: 0.86 },
      { label: "brand material", confidence: 0.72 }
    ],
    sceneLabels: ["brand moodboard", "packaging color", "paper composition"],
    ocrText: "",
    semanticKeywords: ["品牌", "包装", "色板", "纸张", "moodboard", "彩色"]
  },
  "packaging-01.jpg": {
    caption: "运动鞋电商产品主图，主体是一只鞋，带有强对比背景和产品摄影构图。",
    objects: [
      { label: "shoe", confidence: 0.96 },
      { label: "sneaker", confidence: 0.95 },
      { label: "product", confidence: 0.9 }
    ],
    sceneLabels: ["sneaker product", "e-commerce image", "product photography"],
    ocrText: "",
    semanticKeywords: ["鞋", "运动鞋", "产品图", "电商", "主图", "包装"]
  },
  "product-01.jpg": {
    caption: "黑色耳机产品摄影，干净背景和柔和商业光线。",
    objects: [
      { label: "headphones", confidence: 0.95 },
      { label: "product", confidence: 0.9 }
    ],
    sceneLabels: ["product photography", "electronics", "commercial image"],
    ocrText: "",
    semanticKeywords: ["耳机", "产品", "摄影", "电商", "黑色"]
  },
  "fashion-01.jpg": {
    caption: "服装零售陈列视觉，包含真实人物、模特、服饰和品牌消费场景。",
    objects: [
      { label: "person", confidence: 0.92 },
      { label: "people", confidence: 0.88 },
      { label: "clothing", confidence: 0.9 },
      { label: "model", confidence: 0.82 }
    ],
    sceneLabels: ["fashion retail", "people scene", "brand campaign"],
    ocrText: "",
    semanticKeywords: ["人物", "真人", "模特", "服装", "人像", "品牌营销"]
  }
};

const titleModifiers = [
  "冷调",
  "暖光",
  "留白",
  "高对比",
  "柔焦",
  "颗粒",
  "实验",
  "商业",
  "复古",
  "未来感",
  "微质感",
  "轻拟物"
] as const;

export const inspirationAssets: InspirationAsset[] = Array.from(
  { length: 100 },
  (_, index) => {
    const assetSpec = realAssetSpecs[index % realAssetSpecs.length];
    const modifier = titleModifiers[index % titleModifiers.length];
    const variant = Math.floor(index / realAssetSpecs.length) + 1;
    const width = assetSpec.width;
    const height = assetSpec.height;
    const palette = [...assetSpec.dominantColors];
    const title =
      index < realAssetSpecs.length
        ? assetSpec.title
        : `${modifier}${assetSpec.title} ${variant}`;
    const imageUrl = `/mock-inspiration/${assetSpec.fileName}`;
    const isBrowserCaptureSample = index === 1;
    const capturedAt = new Date(
      Date.UTC(2026, 4, 24 - (index % 30), 10 - (index % 8), 30 + (index % 24))
    ).toISOString();
    const keywords = assetSpec.tagIds.map((tagId) => sharedTags[tagId].label);
    const visualSearchPreset = visualSearchPresets[assetSpec.fileName];
    const trashed = index % 9 === 0;
    const deletedAt = trashed
      ? new Date(
          Date.UTC(2026, 4, 25 - (index % 12), 12 - (index % 5), 20 + (index % 28))
        ).toISOString()
      : undefined;

    return {
      id: `inspiration-asset-${String(index + 1).padStart(3, "0")}`,
      title,
      imageUrl,
      thumbnailUrl: imageUrl,
      filePath: "",
      thumbnailPath: imageUrl,
      sourceUrl: assetSpec.sourceUrl,
      sourceTitle: assetSpec.sourceTitle,
      sourceSite: assetSpec.sourceSite,
      sourceType: isBrowserCaptureSample ? "browser-extension" : undefined,
      sourcePageTitle: isBrowserCaptureSample
        ? "Image2 浏览器采集测试页面"
        : undefined,
      sourceOrigin: isBrowserCaptureSample ? "https://example.com" : undefined,
      originalImageUrl: isBrowserCaptureSample
        ? "https://example.com/assets/browser-capture-sample.jpg"
        : undefined,
      capturedMetadata: isBrowserCaptureSample
        ? {
            requestId: "browser-capture-sample",
            source: "browser-extension",
            capturedAt,
            extensionVersion: "0.1.0",
            page: {
              url: "https://example.com/design-reference",
              title: "Image2 浏览器采集测试页面",
              origin: "https://example.com",
              language: "zh-CN"
            },
            image: {
              url: "https://example.com/assets/browser-capture-sample.jpg",
              originalSrc: "https://example.com/assets/browser-capture-sample.jpg",
              alt: title,
              fileName: "browser-capture-sample.jpg",
              mimeType: "image/jpeg",
              naturalWidth: width,
              naturalHeight: height,
              renderedWidth: 420,
              renderedHeight: 280
            },
            domContext: {
              elementTagName: "img",
              elementClasses: ["design-card-image"],
              nearestLinkUrl: "https://example.com/design-reference",
              nearestFigcaption: "一张从网页采集到 Image2 的灵感图",
              surroundingText: assetSpec.description,
              metaDescription: "用于验证 Image2 Chrome 插件采集来源信息的样例页面"
            },
            userAction: {
              modifier: "meta",
              mouseButton: "right",
              clientX: 240,
              clientY: 180
            }
          }
        : undefined,
      width,
      height,
      dominantColors: palette,
      tags: assetSpec.tagIds.map((tagId) => sharedTags[tagId]),
      folderId: trashed ? "all" : assetSpec.folderId,
      previousFolderId: trashed ? assetSpec.folderId : undefined,
      status: trashed ? "trashed" : "active",
      aiPromptTitle: title,
      aiPrompt: `${title}，画面重点是${assetSpec.description}，以${keywords.join("、")}为核心视觉线索，使用 ${palette.join(" ")} 色彩组合。画面需要保留真实网页采集图的主体、材质和构图关系，适合放入 Image2 的生成参考、品牌 moodboard 与素材归档。构图强调${modifier}氛围，输出方向与当前图片主题保持一致。`,
      aiPromptKeywords: [...keywords, modifier, assetSpec.description, palette[0]],
      visualSearch: visualSearchPreset
        ? {
            ...visualSearchPreset,
            caption: `${title}：${visualSearchPreset.caption}`,
            indexedAt: capturedAt,
            indexVersion: 1
          }
        : undefined,
      embeddingStatus: index % 11 === 0 ? "pending" : "ready",
      moderationStatus: "passed",
      capturedAt,
      updatedAt: deletedAt ?? capturedAt,
      deletedAt
    };
  }
);
