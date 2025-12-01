import React from 'react';
import { VariableConfig, VariableType, AnalysisMethod } from '../types';
import { Settings2 } from 'lucide-react';

interface VariableSelectorProps {
  variables: VariableConfig[];
  setVariables: React.Dispatch<React.SetStateAction<VariableConfig[]>>;
}

const VariableSelector: React.FC<VariableSelectorProps> = ({ variables, setVariables }) => {

  const toggleSelect = (key: string) => {
    setVariables(prev => prev.map(v => v.key === key ? { ...v, selected: !v.selected } : v));
  };

  const updateMethod = (key: string, method: AnalysisMethod) => {
    setVariables(prev => prev.map(v => v.key === key ? { ...v, method } : v));
  };

  if (variables.length === 0) {
    return (
      <div className="text-center py-10 text-gray-400 bg-white rounded-lg border border-gray-100 shadow-sm">
        <Settings2 className="w-10 h-10 mx-auto mb-2 opacity-50" />
        <p>请先上传两个数据文件以识别共有变量</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      <div className="bg-gray-50 px-6 py-4 border-b border-gray-200 flex justify-between items-center">
        <h3 className="font-semibold text-gray-800 flex items-center gap-2">
          <Settings2 className="w-5 h-5 text-blue-600" />
          变量配置
        </h3>
        <span className="text-xs text-gray-500 bg-gray-200 px-2 py-1 rounded-full">
          共识别 {variables.length} 个变量
        </span>
      </div>
      
      <div className="max-h-[400px] overflow-y-auto p-4">
        <table className="w-full text-sm text-left">
          <thead className="text-xs text-gray-500 uppercase bg-gray-50 sticky top-0">
            <tr>
              <th className="px-4 py-3 rounded-l-lg">选择</th>
              <th className="px-4 py-3">变量名</th>
              <th className="px-4 py-3">推测类型</th>
              <th className="px-4 py-3 rounded-r-lg">分析方法</th>
            </tr>
          </thead>
          <tbody>
            {variables.map((v) => (
              <tr key={v.key} className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3">
                  <input
                    type="checkbox"
                    checked={v.selected}
                    onChange={() => toggleSelect(v.key)}
                    className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500 cursor-pointer"
                  />
                </td>
                <td className="px-4 py-3 font-medium text-gray-700">{v.label}</td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-1 rounded text-xs font-medium ${
                    v.type === VariableType.CONTINUOUS ? 'bg-blue-100 text-blue-700' : 'bg-orange-100 text-orange-700'
                  }`}>
                    {v.type === VariableType.CONTINUOUS ? '连续变量' : '分类变量'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <select
                    value={v.method}
                    onChange={(e) => updateMethod(v.key, e.target.value as AnalysisMethod)}
                    className="bg-white border border-gray-300 text-gray-700 text-xs rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2"
                    disabled={!v.selected}
                  >
                    <option value={AnalysisMethod.T_TEST}>Mean ± SD (T检验)</option>
                    <option value={AnalysisMethod.MANN_WHITNEY}>Median [IQR] (非参数)</option>
                    <option value={AnalysisMethod.CHI_SQUARE}>n (%) (卡方检验)</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default VariableSelector;
