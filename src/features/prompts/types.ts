export type PromptTemplate = {
  id: string;
  title: string;
  category: string;
  providerTypes: string[];
  prompt: string;
  negativePrompt?: string;
  variables: Array<{
    name: string;
    label: string;
    required: boolean;
    defaultValue?: string;
  }>;
  recommendedParameters: Record<string, unknown>;
  exampleAssetIds: string[];
  tags: string[];
  favorite: boolean;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
};
