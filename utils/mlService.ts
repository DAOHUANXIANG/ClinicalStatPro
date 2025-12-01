import { Dataset, VariableConfig, VariableType, ModelConfig, ModelResult, RocPoint, DcaPoint, FeatureImportance, RcsResult } from '../types';
import { RandomForestClassifier } from 'ml-random-forest';
import { DecisionTreeClassifier } from 'ml-cart';
import { Matrix, inverse } from 'ml-matrix';

// --- Lightweight Implementations of Additional Models ---

// 1. KNN Classifier
class SimpleKNN {
    k: number;
    X_train: number[][];
    y_train: number[];

    constructor(k: number = 5) {
        this.k = k;
        this.X_train = [];
        this.y_train = [];
    }
    train(X: number[][], y: number[]) {
        this.X_train = X;
        this.y_train = y;
    }
    predict(X: number[][]): number[] {
        return X.map(target => {
            const distances = this.X_train.map((x, i) => ({
                d: Math.sqrt(x.reduce((acc, val, idx) => acc + Math.pow(val - target[idx], 2), 0)),
                cls: this.y_train[i]
            }));
            distances.sort((a, b) => a.d - b.d);
            const kNearest = distances.slice(0, this.k);
            const votes = kNearest.reduce((acc, curr) => {
                acc[curr.cls] = (acc[curr.cls] || 0) + 1;
                return acc;
            }, {} as Record<number, number>);
            return (votes[1] || 0) > (votes[0] || 0) ? 1 : 0;
        });
    }
}

// 2. Naive Bayes (Gaussian)
class SimpleNaiveBayes {
    means: number[][];
    stds: number[][];
    priors: number[];

    constructor() {
        this.means = [];
        this.stds = [];
        this.priors = [];
    }
    train(X: number[][], y: number[]) {
        const classes = [0, 1];
        this.priors = classes.map(c => y.filter(v => v === c).length / y.length);
        
        // Calculate mean/std per feature per class
        this.means = classes.map(c => {
            const rows = X.filter((_, i) => y[i] === c);
            if (rows.length === 0) return new Array(X[0].length).fill(0);
            return X[0].map((_, fIdx) => {
                const vals = rows.map(r => r[fIdx]);
                return vals.reduce((a,b) => a+b,0) / vals.length;
            });
        });
        
        this.stds = classes.map((c, cIdx) => {
            const rows = X.filter((_, i) => y[i] === c);
            if (rows.length < 2) return new Array(X[0].length).fill(1);
            return X[0].map((_, fIdx) => {
                const vals = rows.map(r => r[fIdx]);
                const m = this.means[cIdx][fIdx];
                const sumSq = vals.reduce((a,b) => a + Math.pow(b-m, 2), 0);
                return Math.sqrt(sumSq / (vals.length - 1)) + 1e-9; // Avoid zero std
            });
        });
    }
    gaussian(x: number, mean: number, std: number) {
        return (1 / (Math.sqrt(2 * Math.PI) * std)) * Math.exp(-Math.pow(x - mean, 2) / (2 * Math.pow(std, 2)));
    }
    predict(X: number[][]): number[] {
        return X.map(row => {
            const posteriors = [0, 1].map(c => {
                let prior = Math.log(this.priors[c]);
                let likelihood = 0;
                row.forEach((val, fIdx) => {
                    likelihood += Math.log(this.gaussian(val, this.means[c][fIdx], this.stds[c][fIdx]));
                });
                return prior + likelihood;
            });
            return posteriors[1] > posteriors[0] ? 1 : 0;
        });
    }
}

// 3. Simple SVM (Linear with Hinge Loss + L2)
class LinearSVM {
    weights: number[];
    bias: number;
    lr: number;
    lambda: number;
    epochs: number;

    constructor(lr = 0.001, lambda = 0.01, epochs = 1000) {
        this.weights = [];
        this.bias = 0;
        this.lr = lr;
        this.lambda = lambda;
        this.epochs = epochs;
    }

    train(X: number[][], y: number[]) {
        const nFeatures = X[0].length;
        this.weights = new Array(nFeatures).fill(0);
        this.bias = 0;
        
        // Convert 0/1 to -1/1
        const y_svm = y.map(v => v === 0 ? -1 : 1);

        for(let e = 0; e < this.epochs; e++) {
            X.forEach((xi, i) => {
                const yi = y_svm[i];
                let score = this.bias;
                for(let j=0; j<nFeatures; j++) score += this.weights[j] * xi[j];
                
                const condition = yi * score >= 1;
                
                if (condition) {
                     for(let j=0; j<nFeatures; j++) {
                         this.weights[j] -= this.lr * (2 * this.lambda * this.weights[j]);
                     }
                } else {
                     for(let j=0; j<nFeatures; j++) {
                         this.weights[j] -= this.lr * (2 * this.lambda * this.weights[j] - xi[j] * yi);
                     }
                     this.bias -= this.lr * (-yi);
                }
            });
        }
    }
    
    predict(X: number[][]): number[] {
        return X.map(xi => {
             let score = this.bias;
             for(let j=0; j<xi.length; j++) score += this.weights[j] * xi[j];
             return score >= 0 ? 1 : 0;
        });
    }
}

// 4. Simple MLP (1 Hidden Layer)
class SimpleMLP {
    hiddenSize: number;
    w1: number[][];
    b1: number[];
    w2: number[];
    b2: number;
    lr: number;
    epochs: number;

    constructor(hiddenSize = 8, lr = 0.01, epochs = 500) {
        this.hiddenSize = hiddenSize;
        this.lr = lr;
        this.epochs = epochs;
        this.w1 = []; this.b1 = [];
        this.w2 = []; this.b2 = 0;
    }

    sigmoid(x: number) { return 1 / (1 + Math.exp(-x)); }
    dsigmoid(y: number) { return y * (1 - y); }

    train(X: number[][], y: number[]) {
        const inputSize = X[0].length;
        
        // Init weights
        this.w1 = Array.from({length: inputSize}, () => Array.from({length: this.hiddenSize}, () => Math.random() - 0.5));
        this.b1 = new Array(this.hiddenSize).fill(0);
        this.w2 = new Array(this.hiddenSize).fill(0).map(() => Math.random() - 0.5);
        this.b2 = 0;

        for(let e=0; e<this.epochs; e++) {
            X.forEach((xi, i) => {
                // Forward
                const hidden = this.b1.map((b, hIdx) => {
                    let sum = b;
                    for(let j=0; j<inputSize; j++) sum += xi[j] * this.w1[j][hIdx];
                    return this.sigmoid(sum);
                });
                
                let outputSum = this.b2;
                for(let j=0; j<this.hiddenSize; j++) outputSum += hidden[j] * this.w2[j];
                const output = this.sigmoid(outputSum);

                // Backward (MSE Loss derived)
                const error = y[i] - output;
                const dOutput = error * this.dsigmoid(output);

                const dHidden = hidden.map((h, hIdx) => {
                     return dOutput * this.w2[hIdx] * this.dsigmoid(h);
                });

                // Update
                this.b2 += this.lr * dOutput;
                for(let j=0; j<this.hiddenSize; j++) {
                    this.w2[j] += this.lr * dOutput * hidden[j];
                    this.b1[j] += this.lr * dHidden[j];
                    for(let k=0; k<inputSize; k++) {
                        this.w1[k][j] += this.lr * dHidden[j] * xi[k];
                    }
                }
            });
        }
    }
    
    predictProba(X: number[][]): number[] {
         return X.map(xi => {
            const hidden = this.b1.map((b, hIdx) => {
                let sum = b;
                for(let j=0; j<xi.length; j++) sum += xi[j] * this.w1[j][hIdx];
                return this.sigmoid(sum);
            });
            let outputSum = this.b2;
            for(let j=0; j<this.hiddenSize; j++) outputSum += hidden[j] * this.w2[j];
            return this.sigmoid(outputSum);
         });
    }

    predict(X: number[][]): number[] {
        return this.predictProba(X).map(p => p>=0.5 ? 1 : 0);
    }
}

// --- Enhanced Logistic Regression (with Matrix Ops for Hessian/CI) ---
class EnhancedLogisticRegression {
    weights: Matrix;
    bias: number;
    maxBeta: number = 0;
    ranges: Record<number, {min: number, max: number}> = {};
    
    constructor() {
        this.weights = new Matrix([[]]);
        this.bias = 0;
    }

    // Train using Newton-Raphson (IRLS) for faster convergence and Hessian availability
    train(X_raw: number[][], y_raw: number[]): { standardErrors: number[] } {
        // Add intercept column to X
        const X = new Matrix(X_raw.map(r => [1, ...r]));
        const y = Matrix.columnVector(y_raw);
        const n = X.rows;
        const p = X.columns;
        
        // Track ranges for Nomogram
        const nFeatures = X_raw[0].length;
        for(let j=0; j<nFeatures; j++) {
             const col = X_raw.map(r => r[j]);
             this.ranges[j] = { min: Math.min(...col), max: Math.max(...col) };
        }

        // Init betas
        let beta = new Matrix(p, 1).fill(0);
        let lambda = 0.1; // Ridge parameter for stability
        
        for(let iter=0; iter<10; iter++) {
             const linearPred = X.mmul(beta);
             const probs = linearPred.map(v => 1 / (1 + Math.exp(-v)));
             
             // W diagonal matrix
             const W_diag = probs.map(p => p * (1 - p));
             const W = Matrix.diag(W_diag.to1DArray());
             
             // Hessian = X^T W X + lambda * I (Ridge)
             const XT = X.transpose();
             const H = XT.mmul(W).mmul(X);
             const I = Matrix.eye(p, p).mul(lambda);
             const H_reg = H.add(I);

             // Gradient = X^T (y - p)
             const error = y.clone().sub(probs);
             const grad = XT.mmul(error);
             
             try {
                 const H_inv = inverse(H_reg);
                 beta = beta.add(H_inv.mmul(grad));
                 lambda *= 0.5; // Reduce regularization as we converge
             } catch (e) {
                 console.warn("Matrix singular in LR, increasing regularization");
                 lambda *= 10;
             }
        }

        this.bias = beta.get(0, 0);
        const weightsArr = beta.to1DArray().slice(1);
        this.weights = Matrix.columnVector(weightsArr);

        // Calculate Standard Errors
        const linearPred = X.mmul(beta);
        const probs = linearPred.map(v => 1 / (1 + Math.exp(-v)));
        const W_diag = probs.map(p => p * (1 - p));
        const W = Matrix.diag(W_diag.to1DArray().map(v => Math.max(v, 1e-6))); 
        const H = X.transpose().mmul(W).mmul(X).add(Matrix.eye(p,p).mul(1e-4));
        
        let se = new Array(p).fill(0);
        try {
            const cov = inverse(H);
            se = cov.diag().map(Math.sqrt);
        } catch(e) { console.error("Covariance calculation failed", e); }
        
        return { standardErrors: se }; // se[0] is intercept, se[1..] features
    }

    predictProba(X_raw: number[][]): number[] {
         const X = new Matrix(X_raw);
         const z = X.mmul(this.weights).add(this.bias);
         return z.to1DArray().map(v => 1 / (1 + Math.exp(-v)));
    }

    getNomogramData(predictorNames: string[]) {
        const betas = this.weights.to1DArray();
        const contributions = betas.map((b, i) => {
            const range = this.ranges[i].max - this.ranges[i].min;
            return Math.abs(b * range);
        });
        const maxContribution = Math.max(...contributions, 0.0001);
        
        const rows = betas.map((b, i) => {
            return {
                name: predictorNames[i],
                min: this.ranges[i].min,
                max: this.ranges[i].max,
                beta: b,
                points: (Math.abs(b * (this.ranges[i].max - this.ranges[i].min)) / maxContribution) * 100
            };
        });
        return { rows, bias: this.bias, maxContribution };
    }
}

// --- Data Processing ---

const processData = (groupA: Dataset, groupB: Dataset, predictors: VariableConfig[]) => {
    const maps: Record<string, string[]> = {};
    predictors.filter(p => p.type === VariableType.CATEGORICAL).forEach(p => {
        const allVals = [...groupA.data, ...groupB.data].map(d => String(d[p.key] ?? ''));
        maps[p.key] = Array.from(new Set(allVals)).filter(v => v !== '').sort();
    });

    const vectorize = (row: any) => {
        const vec: number[] = [];
        let valid = true;
        predictors.forEach(p => {
            let val = row[p.key];
            if (val === null || val === undefined) valid = false;
            
            if (p.type === VariableType.CATEGORICAL) {
                const str = String(val);
                const idx = maps[p.key].indexOf(str);
                vec.push(idx === -1 ? 0 : idx); 
            } else {
                const num = parseFloat(val);
                if (isNaN(num)) valid = false;
                vec.push(num);
            }
        });
        return { vec, valid };
    };

    const X: number[][] = [];
    const y: number[] = [];

    groupA.data.forEach(row => {
        const { vec, valid } = vectorize(row);
        if (valid) { X.push(vec); y.push(1); }
    });
    groupB.data.forEach(row => {
        const { vec, valid } = vectorize(row);
        if (valid) { X.push(vec); y.push(0); }
    });

    return { X, y, maps };
};

// --- Helper: Permutation Importance ---
const calculatePermutationImportance = (
    model: any, 
    X_test: number[][], 
    y_test: number[], 
    baseMetrics: any,
    predictors: VariableConfig[]
): FeatureImportance[] => {
    const importances: FeatureImportance[] = [];
    const baseAuc = baseMetrics.auc;

    for (let i = 0; i < predictors.length; i++) {
        const col = X_test.map(row => row[i]);
        // Shuffle column
        for (let k = col.length - 1; k > 0; k--) {
            const j = Math.floor(Math.random() * (k + 1));
            [col[k], col[j]] = [col[j], col[k]];
        }
        
        const X_shuffled = X_test.map((row, rIdx) => {
            const newRow = [...row];
            newRow[i] = col[rIdx];
            return newRow;
        });

        let yProb: number[] = [];
        // Handle different model predict interfaces
        if (model instanceof EnhancedLogisticRegression || model instanceof SimpleMLP) {
             yProb = model.predictProba(X_shuffled);
        } else if (model.predict) {
             // For SVM, KNN, RF, DT etc which output 0/1 usually
             const preds = model.predict(X_shuffled);
             yProb = preds.map((p: any) => p); 
        }

        const { metrics } = calculateMetrics(y_test, yProb);
        const importance = Math.max(0, baseAuc - metrics.auc);
        importances.push({ feature: predictors[i].label, importance });
    }

    return importances.sort((a, b) => b.importance - a.importance);
};

// --- Evaluation ---
const calculateMetrics = (yTrue: number[], yProb: number[]): { metrics: any, roc: RocPoint[], dca: DcaPoint[] } => {
    let tp = 0, tn = 0, fp = 0, fn = 0;
    yProb.forEach((p, i) => {
        const pred = p >= 0.5 ? 1 : 0;
        const actual = yTrue[i];
        if (pred === 1 && actual === 1) tp++;
        else if (pred === 0 && actual === 0) tn++;
        else if (pred === 1 && actual === 0) fp++;
        else if (pred === 0 && actual === 1) fn++;
    });

    const accuracy = (tp + tn) / yTrue.length;
    const sensitivity = tp / (tp + fn || 1);
    const specificity = tn / (tn + fp || 1);
    const f1 = 2 * tp / (2 * tp + fp + fn || 1);

    // ROC
    const combined = yTrue.map((t, i) => ({ t, p: yProb[i] })).sort((a, b) => b.p - a.p);
    const roc: RocPoint[] = [{ fpr: 0, tpr: 0 }];
    let auc = 0;
    
    let P = yTrue.filter(x => x === 1).length;
    let N = yTrue.filter(x => x === 0).length;
    let runTP = 0;
    let runFP = 0;
    let prevFPR = 0;
    let prevTPR = 0;

    combined.forEach(d => {
        if (d.t === 1) runTP++;
        else runFP++;
        
        const tpr = runTP / P;
        const fpr = runFP / N;
        roc.push({ fpr, tpr });
        
        auc += (fpr - prevFPR) * (tpr + prevTPR) / 2;
        prevFPR = fpr;
        prevTPR = tpr;
    });

    // DCA
    const dca: DcaPoint[] = [];
    const thresholds = Array.from({length: 100}, (_, i) => i * 0.01);
    const n = yTrue.length;

    thresholds.forEach(pt => {
        if (pt >= 0.95) return; 
        let dcaTP = 0;
        let dcaFP = 0;
        yProb.forEach((p, i) => {
             if (p >= pt) {
                 if (yTrue[i] === 1) dcaTP++;
                 else dcaFP++;
             }
        });
        const nb = (dcaTP / n) - (dcaFP / n) * (pt / (1 - pt));
        dca.push({ threshold: pt, netBenefit: Math.max(-0.05, nb) }); 
    });

    return {
        metrics: { accuracy, sensitivity, specificity, auc, f1 },
        roc,
        dca
    };
};

export const runModeling = async (
    groupA: Dataset, 
    groupB: Dataset, 
    predictors: VariableConfig[], 
    configs: ModelConfig[], 
    splitRatio: number,
    seed: number
): Promise<ModelResult[]> => {

    const { X, y } = processData(groupA, groupB, predictors);
    if (X.length < 10) throw new Error("样本量不足");

    // Shuffle
    const combined = X.map((x, i) => ({ x, y: y[i] }));
    const random = () => { var x = Math.sin(seed++) * 10000; return x - Math.floor(x); };
    combined.sort(() => random() - 0.5);

    const splitIdx = Math.floor(combined.length * splitRatio);
    const train = combined.slice(0, splitIdx);
    const test = combined.slice(splitIdx);
    const X_train = train.map(d => d.x);
    const y_train = train.map(d => d.y);
    const X_test = test.map(d => d.x);
    const y_test = test.map(d => d.y);

    const results: ModelResult[] = [];

    for (const cfg of configs) {
        if (!cfg.enabled) continue;

        let yProb: number[] = [];
        let coeffs: any = undefined;
        let model: any = null;

        if (cfg.type === 'LogisticRegression') {
            const lr = new EnhancedLogisticRegression();
            const { standardErrors } = lr.train(X_train, y_train);
            yProb = lr.predictProba(X_test);
            model = lr;
            
            // Extract coeffs for Nomogram using the new method
            const nomoData = lr.getNomogramData(predictors.map(p => p.label));
            coeffs = nomoData.rows; 
            // We store the simplified rows in coefficients field, but usually this field needs flexible type
            // In the component, we will cast it or handle it.

        } else if (cfg.type === 'RandomForest') {
            const rf = new RandomForestClassifier({
                nEstimators: cfg.params.nEstimators || 50,
                maxDepth: cfg.params.maxDepth || 10,
                seed: seed
            });
            rf.train(X_train, y_train);
            yProb = rf.predict(X_test).map((p: any) => p); 
            model = rf;
        } else if (cfg.type === 'DecisionTree') {
             const dt = new DecisionTreeClassifier({ maxDepth: cfg.params.maxDepth || 10 });
             dt.train(X_train, y_train);
             yProb = dt.predict(X_test).map((p: any) => p);
             model = dt;
        } else if (cfg.type === 'SVM') {
             const svm = new LinearSVM();
             svm.train(X_train, y_train);
             yProb = svm.predict(X_test);
             model = svm;
        } else if (cfg.type === 'KNN') {
             const knn = new SimpleKNN(5);
             knn.train(X_train, y_train);
             yProb = knn.predict(X_test);
             model = knn;
        } else if (cfg.type === 'NaiveBayes') {
             const nb = new SimpleNaiveBayes();
             nb.train(X_train, y_train);
             yProb = nb.predict(X_test);
             model = nb;
        } else if (cfg.type === 'MLP') {
             const mlp = new SimpleMLP(10); // Hidden layer size 10
             mlp.train(X_train, y_train);
             yProb = mlp.predictProba(X_test);
             model = mlp;
        }

        const { metrics, roc, dca } = calculateMetrics(y_test, yProb);
        const importances = calculatePermutationImportance(model, X_test, y_test, metrics, predictors);

        results.push({
            config: cfg,
            metrics,
            rocData: roc,
            dcaData: dca,
            coefficients: coeffs,
            featureImportance: importances
        });
    }

    return results;
};

// --- RCS Analysis Logic with Confidence Intervals ---
export const runRCSAnalysis = async (
    groupA: Dataset,
    groupB: Dataset,
    variable: VariableConfig,
    color: string
): Promise<RcsResult> => {
    // 1. Prepare Data
    const rawX: number[] = [];
    const rawY: number[] = [];
    groupA.data.forEach(d => {
        const val = parseFloat(String(d[variable.key]));
        if (!isNaN(val)) { rawX.push(val); rawY.push(1); }
    });
    groupB.data.forEach(d => {
        const val = parseFloat(String(d[variable.key]));
        if (!isNaN(val)) { rawX.push(val); rawY.push(0); }
    });
    if (rawX.length < 10) throw new Error("样本量不足以进行 RCS 分析");

    // 2. Knots
    const sortedX = [...rawX].sort((a, b) => a - b);
    const p10 = sortedX[Math.floor(rawX.length * 0.1)];
    const p50 = sortedX[Math.floor(rawX.length * 0.5)];
    const p90 = sortedX[Math.floor(rawX.length * 0.9)];
    const knots = [p10, p50, p90];

    // 3. Transform
    const posPart = (x: number) => Math.max(0, x*x*x); 
    const transform = (x: number): number[] => {
        const k1 = knots[0], k2 = knots[1], k3 = knots[2];
        const t1 = x;
        const w2 = (k3 - k1) / (k3 - k2);
        const w3 = (k2 - k1) / (k3 - k2);
        const term = (k: number) => posPart(x - k);
        const t2 = (term(k1) - term(k2) * w2 + term(k3) * w3) / 1000; 
        return [t1, t2]; 
    };

    const X_design = rawX.map(x => transform(x));
    
    // 4. Train Model with Matrix Ops to get Covariance
    const X_mat = new Matrix(X_design.map(r => [1, ...r])); // Add intercept
    const y_mat = Matrix.columnVector(rawY);
    
    // Using IRLS with Ridge for stability
    const n = X_mat.rows;
    const p = X_mat.columns;
    let beta = new Matrix(p, 1).fill(0);
    let lambda = 1.0; // Stronger initial reg for RCS cubic terms

    for(let iter=0; iter<15; iter++) {
         const linear = X_mat.mmul(beta);
         const probs = linear.map(v => 1 / (1 + Math.exp(-v)));
         const W_diag = probs.map(pr => pr * (1 - pr));
         const W = Matrix.diag(W_diag.to1DArray());
         const XT = X_mat.transpose();
         const H = XT.mmul(W).mmul(X_mat);
         const I = Matrix.eye(p, p).mul(lambda);
         
         const error = y_mat.clone().sub(probs);
         const grad = XT.mmul(error);
         
         try {
             const H_inv = inverse(H.add(I));
             beta = beta.add(H_inv.mmul(grad));
             lambda *= 0.5;
         } catch (e) { 
             lambda *= 10;
             console.warn("RCS Matrix Singular, increasing lambda");
         }
    }

    // Covariance Matrix
    let Cov = new Matrix(p, p).fill(0);
    try {
        const linear = X_mat.mmul(beta);
        const probs = linear.map(v => 1 / (1 + Math.exp(-v)));
        const W_diag = probs.map(pr => Math.max(pr * (1 - pr), 1e-6));
        const W = Matrix.diag(W_diag.to1DArray());
        const H = X_mat.transpose().mmul(W).mmul(X_mat).add(Matrix.eye(p,p).mul(0.001));
        Cov = inverse(H);
    } catch(e) { console.warn("RCS Covariance failed", e); }

    // 5. Generate Curve Data with CI
    const minX = sortedX[0];
    const maxX = sortedX[sortedX.length - 1];
    const step = (maxX - minX) / 100;
    
    const curveData = [];
    for(let i=0; i<=100; i++) {
        const val = minX + i * step;
        const vec = transform(val);
        const x_vec = new Matrix([[1, ...vec]]); // row vector
        
        // Point estimate
        const logit = x_vec.mmul(beta).get(0,0);
        const prob = 1 / (1 + Math.exp(-logit));
        
        // Standard Error of Linear Predictor: sqrt( x^T * Cov * x )
        let se = 0;
        try {
            const var_logit = x_vec.mmul(Cov).mmul(x_vec.transpose()).get(0,0);
            se = Math.sqrt(var_logit);
        } catch(e) {}
        
        // 95% CI on Prob scale
        const ci_lower_logit = logit - 1.96 * se;
        const ci_upper_logit = logit + 1.96 * se;
        const ciLower = 1 / (1 + Math.exp(-ci_lower_logit));
        const ciUpper = 1 / (1 + Math.exp(-ci_upper_logit));

        curveData.push({ x: val, y: prob, ciLower, ciUpper });
    }

    return {
        variable: variable.label,
        data: curveData,
        knots,
        color
    };
};
