import React, { useState, useMemo, useRef } from 'react';
import { VariableConfig, VariableType, Dataset } from '../types';
import { calculateCorrelation } from '../utils/stats';
import { 
    ScatterChart, Scatter, XAxis, YAxis, ZAxis, CartesianGrid, Tooltip, 
    ResponsiveContainer, Label, Cell 
} from 'recharts';
import { Download, Settings2, Palette } from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

interface CorrelationViewProps {
  variables: VariableConfig[];
  groupA: Dataset;
  groupB: Dataset;
}

const CorrelationView: React.FC<CorrelationViewProps> = ({ variables, groupA, groupB }) => {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  
  // Only use selected continuous variables
  const continuousVars = useMemo(() => 
      variables.filter(v => v.type === VariableType.CONTINUOUS && v.selected), 
  [variables]);
  
  // State for detail view
  const [varX, setVarX] = useState<string>(continuousVars[0]?.key || '');
  const [varY, setVarY] = useState<string>(continuousVars[1]?.key || '');
  const [method, setMethod] = useState<'pearson' | 'spearman'>('pearson');

  // State for colors
  const [posColor, setPosColor] = useState('#ef4444'); // Red for positive
  const [negColor, setNegColor] = useState('#3b82f6'); // Blue for negative
  const [scatterColor, setScatterColor] = useState('#8884d8'); // Default scatter

  // 1. Calculate Correlation Matrix Data
  const matrixData = useMemo(() => {
      const allData = [...groupA.data, ...groupB.data];
      const data: any[] = [];
      
      // Calculate full matrix
      continuousVars.forEach((v1, i) => {
          continuousVars.forEach((v2, j) => {
              // Optimization: We compute full matrix for easier plotting (i, j)
              const corr = calculateCorrelation(allData, v1.key, v2.key, method);
              data.push({
                  x: i, // Use index for axis positioning
                  y: j, 
                  z: Math.abs(corr), // Bubble size
                  val: corr,
                  nameX: v1.label,
                  nameY: v2.label
              });
          });
      });
      return data;
  }, [continuousVars, groupA, groupB, method]);

  // 2. Calculate Detail Scatter Data
  const scatterData = useMemo(() => {
      if(!varX || !varY) return [];
      const allData = [...groupA.data, ...groupB.data];
      return allData.map(d => ({
          x: Number(d[varX]),
          y: Number(d[varY]),
      })).filter(p => !isNaN(p.x) && !isNaN(p.y));
  }, [varX, varY, groupA, groupB]);

  const detailCorrelation = useMemo(() => {
      if(!varX || !varY) return 0;
      const allData = [...groupA.data, ...groupB.data];
      return calculateCorrelation(allData, varX, varY, method);
  }, [varX, varY, method, groupA, groupB]);

  // --- Handlers ---
  const handleDownload = async (format: 'png' | 'pdf') => {
      if (!chartContainerRef.current) return;
      try {
          const canvas = await html2canvas(chartContainerRef.current, {
              scale: 3, // 300dpi equivalent (approx)
              backgroundColor: '#ffffff',
              useCORS: true
          });
          
          if (format === 'png') {
              const link = document.createElement('a');
              link.download = `Correlation_Analysis_${method}.png`;
              link.href = canvas.toDataURL('image/png');
              link.click();
          } else {
              const imgData = canvas.toDataURL('image/png');
              // A4 Landscape roughly
              const pdf = new jsPDF({ orientation: 'landscape', unit: 'px', format: [canvas.width/3, canvas.height/3] });
              pdf.addImage(imgData, 'PNG', 0, 0, canvas.width/3, canvas.height/3);
              pdf.save(`Correlation_Analysis_${method}.pdf`);
          }
      } catch (e) { alert("下载失败"); }
  };

  if (continuousVars.length < 2) {
    return (
      <div className="p-8 text-center bg-white rounded-xl border border-gray-200 text-gray-500 mt-6">
        请在左侧至少选择两个<b>连续变量</b>以进行相关性分析。
      </div>
    );
  }

  // Helper to format axis ticks for matrix
  const formatTick = (idx: number) => continuousVars[idx]?.label || '';

  return (
    <div className="space-y-6 mt-6">
      
      {/* Global Controls & Header */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm flex flex-wrap justify-between items-center gap-4">
          <div className="flex flex-wrap items-center gap-6">
               {/* Method Selector */}
               <div className="flex flex-col">
                  <label className="text-xs font-semibold text-gray-500 mb-1">相关性算法</label>
                  <select value={method} onChange={e => setMethod(e.target.value as any)} className="border rounded p-1.5 text-sm min-w-[120px] bg-gray-50">
                      <option value="pearson">Pearson (线性)</option>
                      <option value="spearman">Spearman (秩)</option>
                  </select>
              </div>

              {/* Color Pickers */}
              <div className="flex items-center gap-4 border-l pl-6">
                  <div className="flex flex-col items-center">
                      <span className="text-[10px] text-gray-400 mb-1">正相关色</span>
                      <input type="color" value={posColor} onChange={e => setPosColor(e.target.value)} className="w-6 h-6 rounded cursor-pointer border-none bg-transparent"/>
                  </div>
                  <div className="flex flex-col items-center">
                      <span className="text-[10px] text-gray-400 mb-1">负相关色</span>
                      <input type="color" value={negColor} onChange={e => setNegColor(e.target.value)} className="w-6 h-6 rounded cursor-pointer border-none bg-transparent"/>
                  </div>
                  <div className="flex flex-col items-center">
                      <span className="text-[10px] text-gray-400 mb-1">散点色</span>
                      <input type="color" value={scatterColor} onChange={e => setScatterColor(e.target.value)} className="w-6 h-6 rounded cursor-pointer border-none bg-transparent"/>
                  </div>
              </div>
          </div>

          <div className="flex gap-2">
              <button onClick={() => handleDownload('png')} className="flex items-center gap-1 text-sm bg-blue-50 text-blue-600 border border-blue-200 px-3 py-1.5 rounded hover:bg-blue-100 transition-colors">
                  <Download className="w-4 h-4"/> PNG
              </button>
              <button onClick={() => handleDownload('pdf')} className="flex items-center gap-1 text-sm bg-red-50 text-red-600 border border-red-200 px-3 py-1.5 rounded hover:bg-red-100 transition-colors">
                  <Download className="w-4 h-4"/> PDF
              </button>
          </div>
      </div>

      {/* Main Content (Ref for Download) */}
      <div ref={chartContainerRef} className="space-y-6 bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
          
          {/* 1. Correlation Matrix Bubble Chart */}
          <div className="flex flex-col">
              <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                  <Settings2 className="w-5 h-5 text-purple-600" />
                  变量相关性气泡矩阵 (Bubble Matrix)
              </h3>
              <div className="h-[500px] w-full border rounded-lg p-2 relative">
                  <ResponsiveContainer width="100%" height="100%">
                      <ScatterChart margin={{ top: 20, right: 30, bottom: 60, left: 60 }}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis 
                            type="number" 
                            dataKey="x" 
                            name="Variable X" 
                            domain={[0, continuousVars.length - 1]} 
                            tickCount={continuousVars.length} 
                            tickFormatter={formatTick}
                            interval={0}
                            angle={-45}
                            textAnchor="end"
                            height={60}
                            tick={{fontSize: 10}}
                          />
                          <YAxis 
                            type="number" 
                            dataKey="y" 
                            name="Variable Y" 
                            domain={[0, continuousVars.length - 1]} 
                            tickCount={continuousVars.length} 
                            tickFormatter={formatTick}
                            interval={0}
                            tick={{fontSize: 10}}
                            width={100}
                          />
                          <ZAxis type="number" dataKey="z" range={[50, 600]} name="Correlation" />
                          <Tooltip 
                            cursor={{ strokeDasharray: '3 3' }} 
                            content={({ payload }) => {
                                if (payload && payload.length) {
                                    const data = payload[0].payload;
                                    return (
                                        <div className="bg-white p-2 border shadow rounded text-xs">
                                            <p className="font-semibold">{data.nameX} vs {data.nameY}</p>
                                            <p>Corr: <span className="font-mono">{data.val.toFixed(3)}</span></p>
                                        </div>
                                    );
                                }
                                return null;
                            }}
                          />
                          <Scatter data={matrixData} shape="circle">
                              {matrixData.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={entry.val >= 0 ? posColor : negColor} fillOpacity={0.8} />
                              ))}
                          </Scatter>
                      </ScatterChart>
                  </ResponsiveContainer>
              </div>
          </div>

          <hr className="border-gray-100" />

          {/* 2. Detailed Scatter Plot */}
          <div className="flex flex-col">
             <div className="flex justify-between items-end mb-4">
                 <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                    <Settings2 className="w-5 h-5 text-blue-600" />
                    单变量对散点分析
                 </h3>
                 <div className="flex gap-4">
                     <div>
                         <label className="block text-xs text-gray-500">X 轴变量</label>
                         <select value={varX} onChange={e => setVarX(e.target.value)} className="border rounded p-1 text-sm max-w-[150px]">
                             {continuousVars.map(v => <option key={v.key} value={v.key}>{v.label}</option>)}
                         </select>
                     </div>
                     <div>
                         <label className="block text-xs text-gray-500">Y 轴变量</label>
                         <select value={varY} onChange={e => setVarY(e.target.value)} className="border rounded p-1 text-sm max-w-[150px]">
                             {continuousVars.map(v => <option key={v.key} value={v.key}>{v.label}</option>)}
                         </select>
                     </div>
                 </div>
             </div>

             <div className="h-[400px] w-full border rounded-lg p-2 bg-slate-50 relative">
                  <div className="absolute top-4 right-4 bg-white/80 p-2 rounded border shadow-sm z-10">
                       <span className="text-xs text-gray-500 block">Correlation (r)</span>
                       <span className="text-xl font-bold font-mono text-gray-800">{detailCorrelation.toFixed(4)}</span>
                  </div>
                  <ResponsiveContainer width="100%" height="100%">
                      <ScatterChart margin={{ top: 20, right: 20, bottom: 40, left: 40 }}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis type="number" dataKey="x" name={varX}>
                               <Label value={varX} offset={-20} position="insideBottom" />
                          </XAxis>
                          <YAxis type="number" dataKey="y" name={varY}>
                               <Label value={varY} angle={-90} position="insideLeft" />
                          </YAxis>
                          <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                          <Scatter name="Data" data={scatterData} fill={scatterColor} />
                      </ScatterChart>
                  </ResponsiveContainer>
             </div>
          </div>

      </div>
    </div>
  );
};

export default CorrelationView;
