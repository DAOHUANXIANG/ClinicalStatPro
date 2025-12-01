import React, { useRef } from 'react';
import { StatResult, AnalysisMethod } from '../types';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell } from 'recharts';
import { Download, FileImage, FileText } from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

interface ChartSectionProps {
  stats: StatResult[];
  groupAName: string;
  groupBName: string;
}

const ChartSection: React.FC<ChartSectionProps> = ({ stats, groupAName, groupBName }) => {
  const chartContainerRef = useRef<HTMLDivElement>(null);

  // Only visualize top variables
  const interestingStats = stats
    .sort((a, b) => a.pValue - b.pValue)
    .slice(0, 6);

  if (interestingStats.length === 0) return null;

  const handleDownload = async (format: 'png' | 'pdf') => {
    if (!chartContainerRef.current) return;

    try {
        // Increase scale for better quality
        const canvas = await html2canvas(chartContainerRef.current, {
            scale: 2,
            backgroundColor: '#ffffff'
        });

        if (format === 'png') {
            const link = document.createElement('a');
            link.download = 'Analysis_Charts.png';
            link.href = canvas.toDataURL('image/png');
            link.click();
        } else {
            const imgData = canvas.toDataURL('image/png');
            const pdf = new jsPDF({
                orientation: 'landscape',
                unit: 'px',
                format: [canvas.width / 2, canvas.height / 2] // Adjust format to fit image
            });
            pdf.addImage(imgData, 'PNG', 0, 0, canvas.width / 2, canvas.height / 2);
            pdf.save('Analysis_Charts.pdf');
        }
    } catch (err) {
        console.error("Export failed", err);
        alert("下载失败，请重试");
    }
  };

  return (
    <div className="space-y-4 mt-8">
      <div className="flex justify-between items-center">
        <h3 className="text-xl font-bold text-gray-800">数据可视化 (Top Variables)</h3>
        <div className="flex gap-2">
            <button 
                onClick={() => handleDownload('png')}
                className="flex items-center gap-2 px-3 py-1.5 bg-white border border-gray-300 rounded-md text-sm text-gray-700 hover:bg-blue-50 hover:text-blue-600 transition-all shadow-sm"
            >
                <FileImage className="w-4 h-4" />
                下载 PNG
            </button>
            <button 
                onClick={() => handleDownload('pdf')}
                className="flex items-center gap-2 px-3 py-1.5 bg-white border border-gray-300 rounded-md text-sm text-gray-700 hover:bg-red-50 hover:text-red-600 transition-all shadow-sm"
            >
                <FileText className="w-4 h-4" />
                下载 PDF
            </button>
        </div>
      </div>

      <div ref={chartContainerRef} className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50 p-4 rounded-xl">
        {interestingStats.map((stat, idx) => {
          const isCategorical = stat.methodUsed === AnalysisMethod.CHI_SQUARE;
          
          let data = [];
          if (isCategorical) {
               const keys = Array.from(new Set([...Object.keys(stat.rawStats.groupACounts || {}), ...Object.keys(stat.rawStats.groupBCounts || {})]));
               data = keys.map(k => ({
                   name: k,
                   [groupAName]: stat.rawStats.groupACounts?.[k] || 0,
                   [groupBName]: stat.rawStats.groupBCounts?.[k] || 0
               }));
          } else {
              const valA = parseFloat(stat.groupAStat.split(' ')[0]);
              const valB = parseFloat(stat.groupBStat.split(' ')[0]);
              data = [
                  { name: groupAName, value: valA },
                  { name: groupBName, value: valB }
              ];
          }

          return (
            <div key={idx} className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 break-inside-avoid">
              <h4 className="text-sm font-semibold text-gray-700 mb-4 text-center">{stat.variable} <span className="text-gray-400 font-normal text-xs">(P={stat.pValue.toFixed(3)})</span></h4>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  {isCategorical ? (
                      <BarChart data={data}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="name" tick={{fontSize: 12}} />
                          <YAxis tick={{fontSize: 12}} />
                          <Tooltip />
                          <Legend />
                          <Bar dataKey={groupAName} fill="#3b82f6" />
                          <Bar dataKey={groupBName} fill="#10b981" />
                      </BarChart>
                  ) : (
                      <BarChart data={data}>
                           <CartesianGrid strokeDasharray="3 3" vertical={false} />
                           <XAxis dataKey="name" tick={{fontSize: 12}} />
                           <YAxis tick={{fontSize: 12}} domain={[0, 'auto']} />
                           <Tooltip />
                           <Bar dataKey="value" name="Mean / Median">
                              {data.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={index === 0 ? '#3b82f6' : '#10b981'} />
                              ))}
                           </Bar>
                      </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ChartSection;
