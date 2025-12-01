export enum VariableType {
  CONTINUOUS = 'CONTINUOUS',
  CATEGORICAL = 'CATEGORICAL',
}

export enum AnalysisMethod {
  T_TEST = 'T_TEST', // Mean ± SD
  MANN_WHITNEY = 'MANN_WHITNEY', // Median [IQR]
  CHI_SQUARE = 'CHI_SQUARE', // n (%)
}

export interface DataRow {
  [key: string]: string | number | null;
}

export interface Dataset {
  name: string;
  data: DataRow[];
  fileName: string;
}

export interface VariableConfig {
  key: string;
  type: VariableType;
  method: AnalysisMethod;
  label: string;
  selected: boolean;
}

export interface StatResult {
  variable: string;
  groupAStat: string; // e.g., "45.2 ± 3.1" or "20 (40%)"
  groupBStat: string;
  pValue: number;
  statistic: number; // t, z, or chi-square value
  statisticName: string; // 't', 'Z', 'χ²'
  methodUsed: AnalysisMethod;
  rawStats: {
    groupA: number[]; 
    groupB: number[];
    groupACounts?: Record<string, number>;
    groupBCounts?: Record<string, number>;
  };
}

// --- ML Types ---

export type ModelType = 'LogisticRegression' | 'RandomForest' | 'DecisionTree' | 'SVM' | 'MLP' | 'KNN' | 'NaiveBayes';

export interface ModelConfig {
  id: string;
  type: ModelType;
  name: string;
  enabled: boolean;
  params: {
    [key: string]: number;
  };
  color: string;
}

export interface PredictionResult {
  yTrue: number[];
  yProb: number[]; // Probability of class 1
  yPred: number[]; // Predicted class (0 or 1)
}

export interface ModelMetrics {
  accuracy: number;
  sensitivity: number;
  specificity: number;
  auc: number;
  f1: number;
}

export interface RocPoint {
  fpr: number;
  tpr: number;
}

export interface DcaPoint {
  threshold: number;
  netBenefit: number;
}

export interface FeatureImportance {
  feature: string;
  importance: number; // Permutation importance score or coef magnitude
}

export interface RcsResult {
    variable: string;
    data: { x: number; y: number; ciLower: number; ciUpper: number }[]; // x=value, y=probability or OR
    knots: number[];
    color: string;
}

export interface ModelResult {
  config: ModelConfig;
  metrics: ModelMetrics;
  rocData: RocPoint[];
  dcaData: DcaPoint[];
  coefficients?: { name: string; value: number; points?: number }[]; // For Nomogram (LR only)
  featureImportance: FeatureImportance[]; // Sorted importance
}
