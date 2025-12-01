import React, { useRef } from 'react';
import { Upload, FileSpreadsheet, X } from 'lucide-react';
import { Dataset } from '../types';
import { readExcelFile } from '../utils/excelService';

interface FileUploadProps {
  label: string;
  onDataLoaded: (dataset: Dataset | null) => void;
  currentFile: string | null;
}

const FileUpload: React.FC<FileUploadProps> = ({ label, onDataLoaded, currentFile }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const data = await readExcelFile(file);
        onDataLoaded({
            name: label,
            fileName: file.name,
            data: data
        });
      } catch (err) {
        alert("解析 Excel 文件失败，请确保格式正确");
      }
    }
  };

  const clearFile = () => {
      if(fileInputRef.current) fileInputRef.current.value = "";
      onDataLoaded(null);
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-semibold text-gray-700">{label}</span>
      {!currentFile ? (
        <div 
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-gray-300 rounded-lg p-6 flex flex-col items-center justify-center cursor-pointer hover:border-blue-500 hover:bg-blue-50 transition-colors"
        >
          <Upload className="w-8 h-8 text-gray-400 mb-2" />
          <p className="text-sm text-gray-500">点击上传 Excel/CSV</p>
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileChange} 
            accept=".xlsx,.xls,.csv" 
            className="hidden" 
          />
        </div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-lg p-4 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-green-100 rounded-md">
              <FileSpreadsheet className="w-5 h-5 text-green-600" />
            </div>
            <span className="text-sm font-medium text-gray-700 truncate max-w-[150px]">{currentFile}</span>
          </div>
          <button onClick={clearFile} className="text-gray-400 hover:text-red-500 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
};

export default FileUpload;
