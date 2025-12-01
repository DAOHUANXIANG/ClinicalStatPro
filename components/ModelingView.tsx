import React, { useState, useEffect, useRef } from 'react';
import { VariableConfig, Dataset, ModelConfig, ModelResult, VariableType, RcsResult } from '../types';
import { runModeling, runRCSAnalysis } from '../utils/mlService';
import { Play, Settings, BarChart, Spline, ArrowRight, Download, Palette, GitCommit } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, BarChart as RechartsBarChart, Bar, ReferenceLine, Area, AreaChart, ComposedChart } from 'recharts';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

interface ModelingViewProps {
  variables: VariableConfig[];
  groupA: Dataset;
  groupB: Dataset;
}

// Helper component for Nomogram visualization (SVG)
const NomogramChart: React.FC<{ data: any[] }> = ({ data }) => {
    if (!data || data.length === 0) return null;

    // Layout config
    const rowHeight = 40;
    const labelWidth = 120;
    const width = 600;
    const height = (data.length + 2) * rowHeight + 40;
    const scaleStart = labelWidth + 20;
    const scaleEnd = width - 20;
    const scaleWidth = scaleEnd - scaleStart;

    return (
        <div className="w-full overflow-x-auto">
            <svg width={width} height={height} className="text-gray-700">
                {/* Header: Points Scale */}
                <g transform={`translate(0, 30)`}>
                    <text x={labelWidth} y={0} fontSize="12" fontWeight="bold" textAnchor="end">Points</text>
                    <line x1={scaleStart} y1={-5} x2={scaleEnd} y2={-5} stroke="#333" strokeWidth="1" />
                    {[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map(pt => (
                        <g key={pt} transform={`translate(${scaleStart + (pt/100)*scaleWidth}, -5)`}>
                            <line y1={0} y2={-5} stroke="#333" />
                            <text y={-8} textAnchor="middle" fontSize="10">{pt}</text>
                        </g>
                    ))}
                </g>

                {/* Variable Rows */}
                {data.map((row, idx) => {
                    const y = (idx + 1) * rowHeight + 30;
                    // Scale mapping: minVal -> 0 or X, maxVal -> Points
                    // If beta is negative, minVal gives higher points?
                    // We simplified in service: `points` is the score for the full range.
                    // We draw a line from 0 to `row.points` length
                    const isPos = row.beta > 0;
                    const valStart = isPos ? row.min : row.max;
                    const valEnd = isPos ? row.max : row.min;
                    
                    const pLen = row.points; // 0 to 100
                    const lineLen = (pLen / 100) * scaleWidth;

                    return (
                        <g key={idx} transform={`translate(0, ${y})`}>
                            <text x={labelWidth} y={5} fontSize="12" textAnchor="end">{row.name}</text>
                            <line x1={scaleStart} y1={0} x2={scaleStart + lineLen} y2={0} stroke="#4f46e5" strokeWidth="2" />
                            
                            {/* Ticks for min/max */}
                            <g transform={`translate(${scaleStart}, 0)`}>
                                <line y1={0} y2={5} stroke="#333" />
                                <text y={15} textAnchor="middle" fontSize="9">{Number(valStart).toFixed(1)}</text>
                            </g>
                            <g transform={`translate(${scaleStart + lineLen}, 0)`}>
                                <line y1={0} y2={5} stroke="#333" />
                                <text y={15} textAnchor="middle" fontSize="9">{Number(valEnd).toFixed(1)}</text>
                            </g>
                        </g>
                    );
                })}

                {/* Total Points (Simplified) */}
                 <g transform={`translate(0, ${(data.length + 1) * rowHeight + 40})`}>
                    <text x={labelWidth} y={0} fontSize="12" fontWeight="bold" textAnchor="end">Total Points</text>
                     <line x1={scaleStart} y1={0} x2={scaleEnd} y2={0} stroke="#333" strokeWidth="1" />
                    {[0, 20, 40, 60, 80, 100, 120, 140, 160].map(pt => {
                         const x = scaleStart + (pt/160)*scaleWidth;
                         if (x > scaleEnd) return null;
                        return (
                        <g key={pt} transform={`translate(${x}, 0)`}>
                            <line y1={0} y2={5} stroke="#333" />
                            <text y={15} textAnchor="middle" fontSize="10">{pt}</text>
                        </g>
                    )})}
                </g>
            </svg>
            <p className="text-center text-xs text-gray-400 mt-2">注：此图为变量相对风险评分示意图 (Nomogram Preview)</p>
        </div>
    );
};

const ModelingView: React.FC<ModelingViewProps> = ({ variables, groupA, groupB }) => {
  // --- State ---
  const [selectedVars, setSelectedVars] = useState<string[]>(variables.map(v => v.key));
  
  // Enhanced Model List
  const [models, setModels] = useState<ModelConfig[]>([
      { id: 'm1', type: 'LogisticRegression', name: 'Logistic Reg', enabled: true, params: {}, color: '#2563eb' },
      { id: 'm2', type: 'RandomForest', name: 'Random Forest', enabled: false, params: { nEstimators: 50 }, color: '#16a34a' },
      { id: 'm3', type: 'DecisionTree', name: 'Decision Tree', enabled: false, params: { maxDepth: 5 }, color: '#eab308' },
      { id: 'm4', type: 'SVM', name: 'Linear SVM', enabled: false, params: {}, color: '#dc2626' },
      { id: 'm5', type: 'MLP', name: 'Neural Net (MLP)', enabled: false, params: {}, color: '#9333ea' },
      { id: 'm6', type: 'KNN', name: 'KNN', enabled: false, params: {}, color: '#ec4899' },
      { id: 'm7', type: 'NaiveBayes', name: 'Naive Bayes', enabled: false, params: {}, color: '#f97316' },
  ]);

  const [splitRatio, setSplitRatio] = useState(0.7);
  const [seed, setSeed] = useState(42);
  const [isRunning, setIsRunning] = useState(false);
  const [results, setResults] = useState<ModelResult[]>([]);
  const [error, setError] = useState('');

  // RCS State
  const [rcsVariable, setRcsVariable] = useState<string>('');
  const [rcsResult, setRcsResult] = useState<RcsResult | null>(null);
  const [isRcsRunning, setIsRcsRunning] = useState(false);
  const [rcsColor, setRcsColor] = useState('#ea580c');

  const chartsRef = useRef<HTMLDivElement>(null);

  // --- Handlers ---
  const handleRunModel = async () => {
      setIsRunning(true);
      setError('');
      try {
          const predictors = variables.filter(v => selectedVars.includes(v.key));
          if (predictors.length === 0) throw new Error("请至少选择一个变量进行建模");
          const res = await runModeling(groupA, groupB, predictors, models, splitRatio, seed);
          setResults(res);
      } catch (e: any) {
          setError(e.message);
      } finally {
          setIsRunning(false);
      }
  };

  const handleRunRCS = async () => {
      if (!rcsVariable) return;
      setIsRcsRunning(true);
      try {
          const vConfig = variables.find(v => v.key === rcsVariable);
          if (!vConfig) return;
          const res = await runRCSAnalysis(groupA, groupB, vConfig, rcsColor);
          setRcsResult(res);
      } catch (e: any) {
          alert("RCS 分析失败: " + e.message);
      } finally {
          setIsRcsRunning(false);
      }
  };

  const toggleModel = (id: string) => {
      setModels(prev => prev.map(m => m.id === id ? { ...m, enabled: !m.enabled } : m));
  };

  const updateModelColor = (id: string, color: string) => {
      setModels(prev => prev.map(m => m.id === id ? { ...m, color } : m));
  };

  const downloadCharts = async (format: 'png' | 'pdf') => {
      if (!chartsRef.current) return;
      try {
          const canvas = await html2canvas(chartsRef.current, {
              scale: 4, // High Resolution (~300dpi equivalent)
              backgroundColor: '#ffffff'
          });
          if (format === 'png') {
              const link = document.createElement('a');
              link.download = 'Advanced_Modeling_Analysis.png';
              link.href = canvas.toDataURL('image/png');
              link.click();
          } else {
              const imgData = canvas.toDataURL('image/png');
              const pdf = new jsPDF({ orientation: 'landscape', unit: 'px', format: [canvas.width/4, canvas.height/4] });
              pdf.addImage(imgData, 'PNG', 0, 0, canvas.width/4, canvas.height/4);
              pdf.save('Advanced_Modeling_Analysis.pdf');
          }
      } catch (e) { alert("下载失败"); }
  };

  // Default select first continuous var for RCS
  useEffect(() => {
      const cont = variables.find(v => v.type === VariableType.CONTINUOUS);
      if (cont && !rcsVariable) setRcsVariable(cont.key);
  }, [variables]);

  return (
    <div className="space-y-8 mt-6">
      
      {/* 1. Configuration Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
              <h3 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
                  <Settings className="w-4 h-4 text-blue-600" /> 预测变量选择
              </h3>
              <div className="max-h-[300px] overflow-y-auto space-y-2 border p-2 rounded bg-gray-50">
                  {variables.map(v => (
                      <label key={v.key} className="flex items-center gap-2 text-sm cursor-pointer hover:bg-gray-100 p-1 rounded">
                          <input 
                              type="checkbox" 
                              checked={selectedVars.includes(v.key)}
                              onChange={e => {
                                  if (e.target.checked) setSelectedVars([...selectedVars, v.key]);
                                  else setSelectedVars(selectedVars.filter(k => k !== v.key));
                              }}
                              className="rounded text-blue-600"
                          />
                          {v.label}
                      </label>
                  ))}
              </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm lg:col-span-2">
              <div className="flex justify-between items-center mb-4">
                  <h3 className="font-semibold text-gray-800">模型配置 (多模型比较)</h3>
                  <div className="flex gap-4 text-sm">
                      <label className="flex items-center gap-2">
                          训练集:
                          <input type="range" min="0.5" max="0.9" step="0.1" value={splitRatio} onChange={e => setSplitRatio(parseFloat(e.target.value))} />
                          {Math.round(splitRatio * 100)}%
                      </label>
                      <label className="flex items-center gap-2">
                          Seed:
                          <input type="number" value={seed} onChange={e => setSeed(parseInt(e.target.value))} className="w-16 border rounded px-1" />
                      </label>
                  </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[250px] overflow-y-auto">
                  {models.map(m => (
                      <div key={m.id} className={`flex items-center justify-between p-2 rounded border ${m.enabled ? 'border-blue-200 bg-blue-50' : 'border-gray-200 bg-gray-50'}`}>
                          <div className="flex items-center gap-2">
                              <input type="checkbox" checked={m.enabled} onChange={() => toggleModel(m.id)} className="w-4 h-4 text-blue-600" />
                              <span className="text-sm font-medium text-gray-700">{m.name}</span>
                          </div>
                          <div className="flex items-center gap-2">
                              <input 
                                type="color" 
                                value={m.color} 
                                onChange={(e) => updateModelColor(m.id, e.target.value)} 
                                className="w-6 h-6 rounded cursor-pointer border-none bg-transparent" 
                                title="选择曲线颜色"
                              />
                          </div>
                      </div>
                  ))}
              </div>
              
              <button 
                  onClick={handleRunModel}
                  disabled={isRunning}
                  className="mt-6 w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium flex items-center justify-center gap-2 transition-all shadow-md"
              >
                  {isRunning ? '正在建模计算...' : ( <><Play className="w-4 h-4" /> 开始建模分析</> )}
              </button>
              {error && <p className="text-red-500 text-sm mt-2 text-center">{error}</p>}
          </div>
      </div>

      {/* 2. Results Section (Exportable) */}
      {(results.length > 0 || rcsResult) && (
          <div className="space-y-6">
              <div className="flex justify-end gap-2">
                  <button onClick={() => downloadCharts('png')} className="flex items-center gap-1 text-sm bg-white border px-3 py-1 rounded hover:bg-gray-50"><Download className="w-3 h-3"/> PNG (High Res)</button>
                  <button onClick={() => downloadCharts('pdf')} className="flex items-center gap-1 text-sm bg-white border px-3 py-1 rounded hover:bg-gray-50"><Download className="w-3 h-3"/> PDF</button>
              </div>

              <div ref={chartsRef} className="space-y-8 bg-white p-6 rounded-xl border border-gray-200">
                  
                  {results.length > 0 && (
                  <>
                    <h3 className="text-lg font-bold text-gray-800 border-b pb-2">模型评估报告</h3>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                                <tr>
                                    <th className="px-4 py-3">模型</th>
                                    <th className="px-4 py-3">ACC</th>
                                    <th className="px-4 py-3">Sens</th>
                                    <th className="px-4 py-3">Spec</th>
                                    <th className="px-4 py-3">AUC</th>
                                    <th className="px-4 py-3">F1</th>
                                </tr>
                            </thead>
                            <tbody>
                                {results.map((res, i) => (
                                    <tr key={i} className="border-b">
                                        <td className="px-4 py-2 font-medium flex items-center gap-2">
                                            <div className="w-3 h-3 rounded-full" style={{background: res.config.color}}></div>
                                            {res.config.name}
                                        </td>
                                        <td className="px-4 py-2">{res.metrics.accuracy.toFixed(3)}</td>
                                        <td className="px-4 py-2">{res.metrics.sensitivity.toFixed(3)}</td>
                                        <td className="px-4 py-2">{res.metrics.specificity.toFixed(3)}</td>
                                        <td className="px-4 py-2 font-bold">{res.metrics.auc.toFixed(3)}</td>
                                        <td className="px-4 py-2">{res.metrics.f1.toFixed(3)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 h-[320px]">
                        <div className="border rounded-lg p-2">
                            <h4 className="text-center text-sm font-semibold mb-2">ROC 曲线 (多模型)</h4>
                            <ResponsiveContainer width="100%" height="90%">
                                <LineChart>
                                    <CartesianGrid strokeDasharray="3 3" />
                                    <XAxis dataKey="fpr" type="number" label={{ value: '1-Specificity', position: 'insideBottom', offset: -5, fontSize:10 }} domain={[0, 1]} />
                                    <YAxis dataKey="tpr" type="number" label={{ value: 'Sensitivity', angle: -90, position: 'insideLeft', fontSize:10 }} domain={[0, 1]} />
                                    <Tooltip />
                                    <Legend verticalAlign="top" height={20}/>
                                    <Line dataKey="ref" data={[{fpr:0, tpr:0}, {fpr:1, tpr:1}]} type="linear" stroke="#ccc" strokeDasharray="3 3" dot={false} name="Ref" />
                                    {results.map((res, i) => (
                                        <Line key={i} data={res.rocData} dataKey="tpr" type="monotone" stroke={res.config.color} strokeWidth={2} dot={false} name={res.config.name} />
                                    ))}
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                        <div className="border rounded-lg p-2">
                            <h4 className="text-center text-sm font-semibold mb-2">DCA 决策曲线</h4>
                            <ResponsiveContainer width="100%" height="90%">
                                <LineChart>
                                    <CartesianGrid strokeDasharray="3 3" />
                                    <XAxis dataKey="threshold" type="number" label={{ value: 'Probability', position: 'insideBottom', offset: -5, fontSize:10 }} domain={[0, 1]} />
                                    <YAxis dataKey="netBenefit" type="number" label={{ value: 'Net Benefit', angle: -90, position: 'insideLeft', fontSize:10 }} />
                                    <Tooltip />
                                    <Legend verticalAlign="top" height={20}/>
                                    {results.map((res, i) => (
                                        <Line key={i} data={res.dcaData} dataKey="netBenefit" type="monotone" stroke={res.config.color} strokeWidth={2} dot={false} name={res.config.name} />
                                    ))}
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                        <div className="border rounded-lg p-2">
                             <h4 className="text-center text-sm font-semibold mb-2">变量重要性 (Top Model)</h4>
                             <ResponsiveContainer width="100%" height="90%">
                                  <RechartsBarChart layout="vertical" data={results[0].featureImportance.slice(0, 10)} margin={{ left: 20 }}>
                                      <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                                      <XAxis type="number" />
                                      <YAxis dataKey="feature" type="category" width={70} tick={{fontSize: 9}} />
                                      <Tooltip />
                                      <Bar dataKey="importance" fill={results[0].config.color} radius={[0, 4, 4, 0]} name="Importance" />
                                  </RechartsBarChart>
                             </ResponsiveContainer>
                        </div>
                    </div>
                  </>
                  )}
                  
                  {/* Nomogram Section */}
                  {results.find(r => r.config.type === 'LogisticRegression') && (
                      <div className="border-t pt-6">
                           <div className="flex items-center gap-2 mb-4">
                                <GitCommit className="w-5 h-5 text-indigo-600" />
                                <h3 className="text-lg font-bold text-gray-800">列线图 / Nomogram (Logistic Regression)</h3>
                           </div>
                           <div className="bg-slate-50 border rounded-xl p-4 flex justify-center">
                                <NomogramChart data={results.find(r => r.config.type === 'LogisticRegression')?.coefficients || []} />
                           </div>
                      </div>
                  )}

                  {/* RCS Section */}
                  <div className="border-t pt-6">
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                            <Spline className="w-5 h-5 text-orange-600" />
                            <h3 className="text-lg font-bold text-gray-800">RCS 分析 (带 95% 置信区间)</h3>
                        </div>
                        <div className="flex gap-2 items-center">
                            <input type="color" value={rcsColor} onChange={(e) => setRcsColor(e.target.value)} className="w-8 h-8 cursor-pointer rounded" />
                            <select value={rcsVariable} onChange={(e) => setRcsVariable(e.target.value)} className="border rounded p-1 text-sm">
                                <option value="">选择连续变量...</option>
                                {variables.filter(v => v.type === VariableType.CONTINUOUS).map(v => (
                                    <option key={v.key} value={v.key}>{v.label}</option>
                                ))}
                            </select>
                            <button onClick={handleRunRCS} disabled={isRcsRunning || !rcsVariable} className="px-3 py-1 bg-orange-600 text-white rounded text-sm hover:bg-orange-700">
                                {isRcsRunning ? '计算中...' : '绘制'}
                            </button>
                        </div>
                      </div>

                      <div className="h-[300px] border rounded-lg bg-slate-50 p-2 relative">
                          {rcsResult ? (
                              <ResponsiveContainer width="100%" height="100%">
                                  <ComposedChart data={rcsResult.data}>
                                      <CartesianGrid strokeDasharray="3 3" />
                                      <XAxis dataKey="x" type="number" label={{ value: rcsResult.variable, position: 'insideBottom', offset: -5, fontSize: 12 }} domain={['auto', 'auto']} />
                                      <YAxis label={{ value: 'Probability', angle: -90, position: 'insideLeft', fontSize: 12 }} domain={[0, 1]} />
                                      <Tooltip />
                                      <Legend verticalAlign="top"/>
                                      
                                      {/* Confidence Interval Band (Simulated with Masking) */}
                                      {/* Layer 1: Colored Area for Upper Bound */}
                                      <Area type="monotone" dataKey="ciUpper" stroke="none" fill={rcsResult.color} fillOpacity={0.2} name="95% CI" />
                                      
                                      {/* Layer 2: White (Background) Area for Lower Bound to 'erase' the bottom part of Layer 1 */}
                                      {/* Note: This assumes background is bg-slate-50 (#f8fafc). Adjust if background changes. */}
                                      <Area type="monotone" dataKey="ciLower" stroke="none" fill="#f8fafc" fillOpacity={1} name="Mask" legendType="none" tooltipType="none" />
                                      
                                      {/* Lines */}
                                      <Line type="monotone" dataKey="y" stroke={rcsResult.color} strokeWidth={3} dot={false} name="Prediction" />
                                      <Line type="monotone" dataKey="ciUpper" stroke={rcsResult.color} strokeDasharray="3 3" strokeWidth={1} dot={false} legendType="none" />
                                      <Line type="monotone" dataKey="ciLower" stroke={rcsResult.color} strokeDasharray="3 3" strokeWidth={1} dot={false} legendType="none" />
                                      
                                      {rcsResult.knots.map((k, i) => (
                                          <ReferenceLine key={i} x={k} stroke="#999" strokeDasharray="3 3" label={{position: 'top', value: `K${i+1}`, fontSize: 10, fill: '#666'}} />
                                      ))}
                                  </ComposedChart>
                              </ResponsiveContainer>
                          ) : (
                              <div className="h-full flex items-center justify-center text-gray-400 text-sm">选择变量以查看非线性关系</div>
                          )}
                      </div>
                  </div>

              </div>
          </div>
      )}
    </div>
  );
};

export default ModelingView;
