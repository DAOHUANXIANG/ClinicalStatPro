import React, { useState, useEffect } from 'react';
import { Dataset, VariableConfig, VariableType, AnalysisMethod, StatResult } from './types';
import FileUpload from './components/FileUpload';
import VariableSelector from './components/VariableSelector';
import BaselineTable from './components/BaselineTable';
import ChartSection from './components/ChartSection';
import CorrelationView from './components/CorrelationView';
import ModelingView from './components/ModelingView';
import { analyzeVariable, generateMockData } from './utils/stats';
import { analyzeWithGemini } from './utils/geminiService';
import { Activity, BrainCircuit, Loader2, Sparkles, Table2, BarChart3, Network, FlaskConical } from 'lucide-react';

const App: React.FC = () => {
  const [groupA, setGroupA] = useState<Dataset | null>(null);
  const [groupB, setGroupB] = useState<Dataset | null>(null);
  const [variables, setVariables] = useState<VariableConfig[]>([]);
  const [results, setResults] = useState<StatResult[]>([]);
  const [aiAnalysis, setAiAnalysis] = useState<string>("");
  const [isAnalyzingAi, setIsAnalyzingAi] = useState(false);
  const [activeTab, setActiveTab] = useState<'baseline' | 'charts' | 'correlation' | 'modeling'>('baseline');

  // Load Example Data
  const loadExample = () => {
      const mock = generateMockData();
      setGroupA({ name: "治疗组 (Treatment)", fileName: "example_treatment.xlsx", data: mock.groupA });
      setGroupB({ name: "对照组 (Control)", fileName: "example_control.xlsx", data: mock.groupB });
      setAiAnalysis("");
  };

  // Detect variables when both files are loaded
  useEffect(() => {
    if (groupA && groupB) {
      const keysA = Object.keys(groupA.data[0] || {});
      const keysB = Object.keys(groupB.data[0] || {});
      
      const commonKeys = keysA.filter(k => keysB.includes(k));
      
      const newConfigs: VariableConfig[] = commonKeys.filter(k => k !== 'ID').map(key => {
        const sampleVal = groupA.data.find(d => d[key] !== null && d[key] !== undefined)?.[key];
        const isNumber = typeof sampleVal === 'number';
        
        let type = VariableType.CATEGORICAL;
        let method = AnalysisMethod.CHI_SQUARE;

        if (isNumber) {
           const distinctValues = new Set(groupA.data.map(d => d[key]).slice(0, 50));
           if (distinctValues.size > 5) {
             type = VariableType.CONTINUOUS;
             method = AnalysisMethod.T_TEST;
           }
        }

        return {
          key,
          label: key,
          type,
          method,
          selected: true
        };
      });
      setVariables(newConfigs);
    } else {
      setVariables([]);
      setResults([]);
    }
  }, [groupA, groupB]);

  // Run analysis when variables change
  useEffect(() => {
    if (groupA && groupB && variables.length > 0) {
      const selectedVars = variables.filter(v => v.selected);
      const newResults = selectedVars.map(v => {
        return {
            variable: v.label,
            methodUsed: v.method,
            ...analyzeVariable(v.key, v.method, groupA.data, groupB.data)
        };
      });
      setResults(newResults);
    }
  }, [variables, groupA, groupB]);

  const handleAiAnalysis = async () => {
      if(results.length === 0) return;
      setIsAnalyzingAi(true);
      setAiAnalysis("");
      try {
        const text = await analyzeWithGemini(results, groupA?.name || "Group A", groupB?.name || "Group B");
        setAiAnalysis(text);
      } catch (e: any) {
        setAiAnalysis(e.message || "Error analyzing data");
      } finally {
        setIsAnalyzingAi(false);
      }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-20">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-blue-600 p-2 rounded-lg">
              <Activity className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-700 to-indigo-700">
              ClinicalStatPro
            </h1>
          </div>
          <div className="text-sm text-gray-500 hidden md:block">
            临床数据分析与 AI 解读平台
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          <div className="lg:col-span-1 space-y-6">
            <section className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 relative overflow-hidden">
               {!groupA && (
                   <div className="absolute top-0 right-0 p-4">
                        <button 
                            onClick={loadExample}
                            className="flex items-center gap-1 text-xs font-medium text-blue-600 bg-blue-50 px-3 py-1.5 rounded-full hover:bg-blue-100 transition-colors border border-blue-200"
                        >
                            <Sparkles className="w-3 h-3" />
                            试用示例数据
                        </button>
                   </div>
               )}

              <h2 className="text-lg font-semibold mb-4 text-gray-800">1. 数据上传</h2>
              <div className="space-y-4">
                <FileUpload 
                  label="试验组 (Group A)" 
                  currentFile={groupA?.fileName || null} 
                  onDataLoaded={setGroupA} 
                />
                <div className="border-t border-gray-100 my-2"></div>
                <FileUpload 
                  label="对照组 (Group B)" 
                  currentFile={groupB?.fileName || null} 
                  onDataLoaded={setGroupB} 
                />
              </div>
            </section>

            <section>
              <VariableSelector variables={variables} setVariables={setVariables} />
            </section>
          </div>

          <div className="lg:col-span-2 space-y-6">
            
            {results.length > 0 ? (
               <>
                 <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-4">
                    <div>
                        <h2 className="text-2xl font-bold text-gray-800">分析结果</h2>
                        <p className="text-sm text-gray-500 mt-1">自动生成的统计分析与可视化</p>
                    </div>
                    <button 
                        onClick={handleAiAnalysis}
                        disabled={isAnalyzingAi}
                        className="flex items-center justify-center gap-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white px-5 py-2.5 rounded-lg shadow-md transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {isAnalyzingAi ? <Loader2 className="w-4 h-4 animate-spin" /> : <BrainCircuit className="w-4 h-4" />}
                        AI 智能解读报告
                    </button>
                 </div>

                 {aiAnalysis && (
                    <div className="bg-gradient-to-br from-indigo-50 to-purple-50 p-6 rounded-xl border border-indigo-100 shadow-inner mb-6 animate-in fade-in slide-in-from-top-4 duration-500">
                        <div className="flex items-center gap-2 mb-3">
                            <BrainCircuit className="w-5 h-5 text-indigo-600" />
                            <h3 className="font-bold text-indigo-900">AI 解读报告</h3>
                        </div>
                        <div className="prose prose-sm max-w-none text-indigo-900/80 whitespace-pre-wrap leading-relaxed">
                            {aiAnalysis}
                        </div>
                    </div>
                 )}

                 <div className="border-b border-gray-200 mb-6 overflow-x-auto">
                    <nav className="-mb-px flex space-x-8 min-w-max" aria-label="Tabs">
                        <button
                          onClick={() => setActiveTab('baseline')}
                          className={`
                            whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center gap-2
                            ${activeTab === 'baseline'
                              ? 'border-blue-500 text-blue-600'
                              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}
                          `}
                        >
                          <Table2 className="w-4 h-4" />
                          基线表 (Table 1)
                        </button>
                        <button
                          onClick={() => setActiveTab('charts')}
                          className={`
                            whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center gap-2
                            ${activeTab === 'charts'
                              ? 'border-blue-500 text-blue-600'
                              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}
                          `}
                        >
                          <BarChart3 className="w-4 h-4" />
                          可视化图表
                        </button>
                        <button
                          onClick={() => setActiveTab('correlation')}
                          className={`
                            whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center gap-2
                            ${activeTab === 'correlation'
                              ? 'border-blue-500 text-blue-600'
                              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}
                          `}
                        >
                          <Network className="w-4 h-4" />
                          相关性分析
                        </button>
                        <button
                          onClick={() => setActiveTab('modeling')}
                          className={`
                            whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center gap-2
                            ${activeTab === 'modeling'
                              ? 'border-indigo-500 text-indigo-600'
                              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}
                          `}
                        >
                          <FlaskConical className="w-4 h-4" />
                          高级建模 & 诊断
                        </button>
                    </nav>
                 </div>

                 <div className="min-h-[400px]">
                    {activeTab === 'baseline' && (
                        <BaselineTable stats={results} groupAName={groupA?.name || 'A'} groupBName={groupB?.name || 'B'} />
                    )}
                    {activeTab === 'charts' && (
                        <ChartSection stats={results} groupAName={groupA?.name || 'A'} groupBName={groupB?.name || 'B'} />
                    )}
                    {activeTab === 'correlation' && groupA && groupB && (
                        <CorrelationView variables={variables} groupA={groupA} groupB={groupB} />
                    )}
                    {activeTab === 'modeling' && groupA && groupB && (
                        <ModelingView variables={variables} groupA={groupA} groupB={groupB} />
                    )}
                 </div>
               </>
            ) : (
                <div className="h-full flex flex-col items-center justify-center text-gray-400 min-h-[400px] border-2 border-dashed border-gray-200 rounded-xl bg-gray-50/50">
                    <Activity className="w-16 h-16 mb-4 opacity-20" />
                    <p className="text-lg font-medium text-gray-500">欢迎使用 ClinicalStatPro</p>
                    <p className="text-sm text-gray-400 mt-2 text-center max-w-xs">
                        请在左侧上传 Excel 数据，或点击上方的 <span className="text-blue-500 font-semibold">"试用示例数据"</span> 快速体验
                    </p>
                </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default App;
