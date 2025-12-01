import { GoogleGenAI } from "@google/genai";
import { StatResult } from "../types";

export const analyzeWithGemini = async (stats: StatResult[], groupAName: string, groupBName: string): Promise<string> => {
  if (!process.env.API_KEY) {
    throw new Error("API Key is missing. Please configure it in the environment.");
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  // Format data for the prompt
  const tableSummary = stats.map(s => 
    `- Variable: ${s.variable} (${s.methodUsed}) | ${groupAName}: ${s.groupAStat} | ${groupBName}: ${s.groupBStat} | P-value: ${s.pValue.toFixed(4)}`
  ).join('\n');

  const prompt = `
    作为一名资深临床统计学家，请分析以下基线表（Table 1）的数据。
    
    组别定义:
    - 组 A: ${groupAName}
    - 组 B: ${groupBName}
    
    数据摘要:
    ${tableSummary}
    
    请提供一份专业的解读报告，包含以下内容：
    1. 两组基线特征是否均衡（关注 P < 0.05 的变量）。
    2. 如果存在显著差异，这些差异对临床研究结果可能产生的潜在偏倚或影响。
    3. 针对不平衡变量的建议（如倾向性评分匹配、协变量调整等）。
    4. 语言简洁、专业，直接给出结论。
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        temperature: 0.3, // Lower temperature for more analytical/deterministic output
      }
    });
    
    return response.text || "无法生成分析结果。";
  } catch (error) {
    console.error("Gemini API Error:", error);
    throw new Error("调用 AI 分析失败，请检查网络或 API Key。");
  }
};
