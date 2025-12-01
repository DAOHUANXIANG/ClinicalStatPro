import { AnalysisMethod, VariableType } from '../types';

// Helper: Mean
const mean = (data: number[]) => {
  if (data.length === 0) return 0;
  return data.reduce((a, b) => a + b, 0) / data.length;
};

// Helper: Standard Deviation
const stdDev = (data: number[], m?: number) => {
  if (data.length <= 1) return 0;
  const mu = m || mean(data);
  const sumSq = data.reduce((a, b) => a + Math.pow(b - mu, 2), 0);
  return Math.sqrt(sumSq / (data.length - 1));
};

// Helper: Median & IQR
const medianIQR = (data: number[]) => {
  if (data.length === 0) return { median: 0, q1: 0, q3: 0 };
  const sorted = [...data].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const q1 = sorted[Math.floor(sorted.length * 0.25)];
  const q3 = sorted[Math.floor(sorted.length * 0.75)];
  return { median, q1, q3 };
};

// Helper: Normal CDF
const normalcdf = (mean: number) => {   
    var z = mean;   
    var t = 1 / (1 + 0.2316419 * Math.abs(z));   
    var d = 0.3989423 * Math.exp(-z * z / 2);   
    var prob = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));   
    if (z > 0) prob = 1 - prob;   
    return prob;   
}

// Helper: T-Test
const tTest = (sample1: number[], sample2: number[]) => {
  const n1 = sample1.length;
  const n2 = sample2.length;
  if (n1 < 2 || n2 < 2) return { t: 0, p: 1 };

  const m1 = mean(sample1);
  const m2 = mean(sample2);
  const v1 = Math.pow(stdDev(sample1, m1), 2);
  const v2 = Math.pow(stdDev(sample2, m2), 2);

  const se = Math.sqrt(v1 / n1 + v2 / n2);
  if (se === 0) return { t: 0, p: 1 };
  const t = (m1 - m2) / se; // Signed t
  
  // DF approx
  const df = Math.pow(v1 / n1 + v2 / n2, 2) / (Math.pow(v1 / n1, 2) / (n1 - 1) + Math.pow(v2 / n2, 2) / (n2 - 1));
  
  // P-value
  let p = 1.0;
  if (df > 0) {
      // Use Normal approx for UI responsiveness if no heavy lib
      p = 2 * (1 - normalcdf(Math.abs(t)));
  }
  return { t, p };
};

// Helper: Chi-Square
const chiSquareTest = (groupA: string[], groupB: string[]) => {
  const uniqueValues = Array.from(new Set([...groupA, ...groupB])).filter(v => v != null);
  if (uniqueValues.length === 0) return { chi2: 0, p: 1 };

  const nA = groupA.length;
  const nB = groupB.length;
  const total = nA + nB;

  let chiSq = 0;

  uniqueValues.forEach(val => {
    const obsA = groupA.filter(v => v === val).length;
    const obsB = groupB.filter(v => v === val).length;
    
    const countTotal = obsA + obsB;
    const expA = (countTotal * nA) / total;
    const expB = (countTotal * nB) / total;

    if (expA > 0) chiSq += Math.pow(obsA - expA, 2) / expA;
    if (expB > 0) chiSq += Math.pow(obsB - expB, 2) / expB;
  });

  const p = Math.max(0, Math.exp(-0.5 * chiSq)); 

  return { chi2: chiSq, p };
};

// Helper: Mann-Whitney U approx to Z
const mannWhitneyTest = (sample1: number[], sample2: number[]) => {
    const n1 = sample1.length;
    const n2 = sample2.length;
    if (n1 === 0 || n2 === 0) return { z: 0, p: 1 };

    // Rank data
    const all = [...sample1.map(v => ({v, g:1})), ...sample2.map(v => ({v, g:2}))];
    all.sort((a, b) => a.v - b.v);
    
    let rankSum1 = 0;
    for(let i=0; i<all.length; i++) {
        if (all[i].g === 1) rankSum1 += (i + 1);
    }

    const u1 = rankSum1 - (n1 * (n1 + 1)) / 2;
    const mu = (n1 * n2) / 2;
    const sigma = Math.sqrt((n1 * n2 * (n1 + n2 + 1)) / 12);
    
    const z = (u1 - mu) / sigma;
    const p = 2 * (1 - normalcdf(Math.abs(z)));
    
    return { z, p };
}

// Main Analysis Function
export const analyzeVariable = (
  key: string,
  method: AnalysisMethod,
  dataA: any[],
  dataB: any[]
): { groupAStat: string; groupBStat: string; pValue: number; statistic: number; statisticName: string; rawStats: any } => {
  
  const rawA = dataA.map(row => row[key]);
  const rawB = dataB.map(row => row[key]);

  if (method === AnalysisMethod.T_TEST) {
    const numsA = rawA.filter(v => typeof v === 'number' && !isNaN(v)) as number[];
    const numsB = rawB.filter(v => typeof v === 'number' && !isNaN(v)) as number[];
    
    if (numsA.length < 2 || numsB.length < 2) {
         return {
            groupAStat: 'N/A', groupBStat: 'N/A', pValue: 1, statistic: 0, statisticName: 't', rawStats: { groupA: [], groupB: [] }
         }
    }

    const res = tTest(numsA, numsB);

    return {
      groupAStat: `${mean(numsA).toFixed(2)} ± ${stdDev(numsA).toFixed(2)}`,
      groupBStat: `${mean(numsB).toFixed(2)} ± ${stdDev(numsB).toFixed(2)}`,
      pValue: res.p,
      statistic: res.t,
      statisticName: 't',
      rawStats: { groupA: numsA, groupB: numsB }
    };
  } 
  else if (method === AnalysisMethod.MANN_WHITNEY) {
     const numsA = rawA.filter(v => typeof v === 'number' && !isNaN(v)) as number[];
     const numsB = rawB.filter(v => typeof v === 'number' && !isNaN(v)) as number[];
     
     if (numsA.length < 2 || numsB.length < 2) {
         return {
            groupAStat: 'N/A', groupBStat: 'N/A', pValue: 1, statistic: 0, statisticName: 'Z', rawStats: { groupA: [], groupB: [] }
         }
     }

     const statsA = medianIQR(numsA);
     const statsB = medianIQR(numsB);
     const res = mannWhitneyTest(numsA, numsB);

     return {
       groupAStat: `${statsA.median.toFixed(2)} [${statsA.q1.toFixed(2)}, ${statsA.q3.toFixed(2)}]`,
       groupBStat: `${statsB.median.toFixed(2)} [${statsB.q1.toFixed(2)}, ${statsB.q3.toFixed(2)}]`,
       pValue: res.p, 
       statistic: res.z,
       statisticName: 'Z',
       rawStats: { groupA: numsA, groupB: numsB }
     };
  } 
  else {
    const catsA = rawA.map(String);
    const catsB = rawB.map(String);
    
    const getCounts = (arr: string[]) => {
      return arr.reduce((acc, curr) => {
        acc[curr] = (acc[curr] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);
    };

    const countsA = getCounts(catsA);
    const countsB = getCounts(catsB);
    
    const topKey = Object.keys(countsA).sort((a,b) => countsA[b] - countsA[a])[0] || 'N/A';
    
    const countA = countsA[topKey] || 0;
    const countB = countsB[topKey] || 0;
    const pctA = ((countA / Math.max(1, catsA.length)) * 100).toFixed(1);
    const pctB = ((countB / Math.max(1, catsB.length)) * 100).toFixed(1);

    const res = chiSquareTest(catsA, catsB);

    return {
      groupAStat: `${countA} (${pctA}%)`, 
      groupBStat: `${countB} (${pctB}%)`,
      pValue: res.p,
      statistic: res.chi2,
      statisticName: 'χ²',
      rawStats: { groupA: [], groupB: [], groupACounts: countsA, groupBCounts: countsB }
    };
  }
};

export const calculateCorrelation = (data: any[], keyX: string, keyY: string, method: 'pearson' | 'spearman' = 'pearson'): number => {
    const validPairs = data.filter(d => 
        typeof d[keyX] === 'number' && !isNaN(d[keyX]) && 
        typeof d[keyY] === 'number' && !isNaN(d[keyY])
    );

    if (validPairs.length < 2) return 0;

    let x = validPairs.map(d => d[keyX] as number);
    let y = validPairs.map(d => d[keyY] as number);

    if (method === 'spearman') {
        // Convert to ranks
        const rank = (arr: number[]) => {
            const sorted = arr.map((v, i) => ({v, i})).sort((a, b) => a.v - b.v);
            const ranks = new Array(arr.length).fill(0);
            for(let i=0; i<sorted.length; i++) ranks[sorted[i].i] = i + 1;
            // Simple rank (no tie adjustment for this demo)
            return ranks;
        };
        x = rank(x);
        y = rank(y);
    }

    const n = validPairs.length;
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
    const sumX2 = x.reduce((sum, xi) => sum + xi * xi, 0);
    const sumY2 = y.reduce((sum, yi) => sum + yi * yi, 0);

    const numerator = (n * sumXY) - (sumX * sumY);
    const denominator = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));

    return denominator === 0 ? 0 : numerator / denominator;
};


export const generateMockData = () => {
    const generateGroup = (n: number, isTreatment: boolean) => {
        return Array.from({ length: n }).map((_, i) => {
            const ageBase = isTreatment ? 62 : 58;
            const bmiBase = isTreatment ? 24 : 26;
            
            // Generate some separation for ML models
            const bioX = normalRandom() * 5 + (isTreatment ? 25 : 15);
            const bioY = normalRandom() * 10 + (isTreatment ? 100 : 130);

            return {
                "ID": i + 1,
                "Age": Math.floor(normalRandom() * 10 + ageBase),
                "Gender": Math.random() > 0.5 ? "Male" : "Female",
                "BMI": parseFloat((normalRandom() * 3 + bmiBase).toFixed(1)),
                "Smoker": Math.random() > (isTreatment ? 0.7 : 0.5) ? "Yes" : "No",
                "Biomarker_X": parseFloat(bioX.toFixed(2)),
                "Biomarker_Y": parseFloat(bioY.toFixed(2)),
            };
        });
    };

    return {
        groupA: generateGroup(100, true), // Treatment (Outcome=1)
        groupB: generateGroup(100, false) // Control (Outcome=0)
    };
};

function normalRandom() {
    let u = 0, v = 0;
    while(u === 0) u = Math.random(); 
    while(v === 0) v = Math.random();
    return Math.sqrt( -2.0 * Math.log( u ) ) * Math.cos( 2.0 * Math.PI * v );
}
