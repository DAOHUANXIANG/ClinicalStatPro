import React, { useState } from 'react';
import { StatResult, AnalysisMethod } from '../types';
import { Download, Edit2, Save } from 'lucide-react';
import * as XLSX from 'xlsx';

interface BaselineTableProps {
  stats: StatResult[];
  groupAName: string;
  groupBName: string;
}

const BaselineTable: React.FC<BaselineTableProps> = ({ stats, groupAName, groupBName }) => {
  const [headers, setHeaders] = useState({
      variable: "变量 (Variable)",
      groupA: groupAName,
      groupB: groupBName,
      statistic: "统计量 (Stat)",
      pValue: "P 值 (P-value)"
  });
  const [isEditing, setIsEditing] = useState(false);

  const exportTable = () => {
    const wsData = [
      [headers.variable, headers.groupA, headers.groupB, headers.statistic, headers.pValue, '统计方法'],
      ...stats.map(s => [
        s.variable, 
        s.groupAStat, 
        s.groupBStat,
        `${s.statisticName}=${s.statistic.toFixed(3)}`,
        s.pValue < 0.001 ? '<0.001' : s.pValue.toFixed(3),
        s.methodUsed
      ])
    ];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    XLSX.utils.book_append_sheet(wb, ws, "Baseline Table");
    XLSX.writeFile(wb, "Table1_Baseline.xlsx");
  };

  if (stats.length === 0) return null;

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden mt-6">
      <div className="bg-gray-50 px-6 py-4 border-b border-gray-200 flex justify-between items-center">
        <h3 className="font-semibold text-gray-800 flex items-center gap-2">
            基线特征表 (Table 1)
            <button 
                onClick={() => setIsEditing(!isEditing)}
                className="p-1 hover:bg-gray-200 rounded text-gray-500"
                title="编辑列名"
            >
                {isEditing ? <Save className="w-4 h-4 text-green-600" /> : <Edit2 className="w-4 h-4" />}
            </button>
        </h3>
        <button 
          onClick={exportTable}
          className="flex items-center gap-2 px-3 py-1.5 bg-white border border-gray-300 rounded-md text-sm text-gray-700 hover:bg-gray-50 hover:text-blue-600 transition-all shadow-sm"
        >
          <Download className="w-4 h-4" />
          导出 Excel
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs text-gray-500 uppercase bg-gray-50 border-b">
            <tr>
              <th className="px-6 py-3 font-medium">
                  {isEditing ? <input value={headers.variable} onChange={e => setHeaders({...headers, variable: e.target.value})} className="bg-white border p-1 rounded w-full" /> : headers.variable}
              </th>
              <th className="px-6 py-3 font-medium">
                  {isEditing ? <input value={headers.groupA} onChange={e => setHeaders({...headers, groupA: e.target.value})} className="bg-white border p-1 rounded w-full" /> : headers.groupA}
              </th>
              <th className="px-6 py-3 font-medium">
                  {isEditing ? <input value={headers.groupB} onChange={e => setHeaders({...headers, groupB: e.target.value})} className="bg-white border p-1 rounded w-full" /> : headers.groupB}
              </th>
              <th className="px-6 py-3 font-medium">
                   {isEditing ? <input value={headers.statistic} onChange={e => setHeaders({...headers, statistic: e.target.value})} className="bg-white border p-1 rounded w-full" /> : headers.statistic}
              </th>
              <th className="px-6 py-3 font-medium">
                   {isEditing ? <input value={headers.pValue} onChange={e => setHeaders({...headers, pValue: e.target.value})} className="bg-white border p-1 rounded w-full" /> : headers.pValue}
              </th>
            </tr>
          </thead>
          <tbody>
            {stats.map((row, idx) => (
              <tr key={idx} className="bg-white border-b hover:bg-gray-50">
                <td className="px-6 py-4 font-medium text-gray-900">
                  {row.variable}
                  <div className="text-xs text-gray-400 font-normal mt-0.5">
                    {row.methodUsed === AnalysisMethod.T_TEST ? 'Mean ± SD' : 
                     row.methodUsed === AnalysisMethod.MANN_WHITNEY ? 'Median [IQR]' : 'n (%)'}
                  </div>
                </td>
                <td className="px-6 py-4 text-gray-700">{row.groupAStat}</td>
                <td className="px-6 py-4 text-gray-700">{row.groupBStat}</td>
                <td className="px-6 py-4 text-gray-700 font-mono text-xs">
                    {row.statisticName} = {row.statistic.toFixed(3)}
                </td>
                <td className={`px-6 py-4 font-mono font-medium ${row.pValue < 0.05 ? 'text-red-600' : 'text-gray-600'}`}>
                  {row.pValue < 0.001 ? '< 0.001' : row.pValue.toFixed(3)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default BaselineTable;
