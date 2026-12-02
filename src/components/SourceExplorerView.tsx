import React, { useMemo, useState } from 'react';
import { Check, Copy, FileCode2, FolderOpen } from 'lucide-react';
import { ANDROID_PROJECT_FILES, AndroidSourceFile } from '../data/androidProjectFiles';

const CATEGORIES: Array<'All' | AndroidSourceFile['category']> = [
  'All',
  'Kotlin Core',
  'Computer Vision',
  'Jetpack Compose UI',
  'Gradle & Manifest',
  'Android Resources',
];

export const SourceExplorerView: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<'All' | AndroidSourceFile['category']>('All');
  const [selectedPath, setSelectedPath] = useState<string>(
    ANDROID_PROJECT_FILES.find((f) => f.name === 'ScreenAnalyzer.kt')?.path ??
      ANDROID_PROJECT_FILES[0]?.path ??
      ''
  );
  const [copied, setCopied] = useState(false);

  const filteredFiles = useMemo(() => {
    if (selectedCategory === 'All') return ANDROID_PROJECT_FILES;
    return ANDROID_PROJECT_FILES.filter((f) => f.category === selectedCategory);
  }, [selectedCategory]);

  const activeFile = useMemo(
    () => ANDROID_PROJECT_FILES.find((f) => f.path === selectedPath) ?? filteredFiles[0] ?? null,
    [selectedPath, filteredFiles]
  );

  const handleCopy = async () => {
    if (!activeFile) return;
    await navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-100">
            Android Studio Kotlin &amp; Jetpack Compose Source
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Complete Gradle Kotlin DSL project ({ANDROID_PROJECT_FILES.length} files) including MediaProjection, AccessibilityService, OpenCV ScreenAnalyzer, and ML Kit ScoreVerifier.
          </p>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#0F172A] border border-slate-800">
          {CATEGORIES.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* File Tree Sidebar */}
        <aside className="lg:col-span-4 xl:col-span-3 rounded-2xl bg-[#0F172A] border border-slate-800 p-3 max-h-[680px] overflow-y-auto">
          <div className="flex items-center gap-2 px-2 py-2 text-xs font-medium text-slate-400 border-b border-slate-800 mb-2">
            <FolderOpen className="w-4 h-4 text-blue-400 shrink-0" />
            <span>android-app /</span>
          </div>
          <div className="space-y-1">
            {filteredFiles.map((file) => {
              const isSelected = activeFile?.path === file.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors cursor-pointer flex items-start gap-2.5 ${
                    isSelected
                      ? 'bg-blue-600/15 border border-blue-500/40 text-white'
                      : 'border border-transparent text-slate-300 hover:bg-[#162033]'
                  }`}
                >
                  <FileCode2
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      isSelected ? 'text-emerald-400' : 'text-slate-500'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{file.name}</div>
                    <div className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                      {file.path}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Source Viewer */}
        <div className="lg:col-span-8 xl:col-span-9 rounded-2xl bg-[#0B111E] border border-slate-800 overflow-hidden flex flex-col max-h-[680px]">
          {activeFile ? (
            <>
              <div className="px-5 py-3.5 bg-[#0F172A] border-b border-slate-800 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-100 truncate">
                    {activeFile.name}
                  </div>
                  <div className="text-xs font-mono text-slate-400 truncate mt-0.5">
                    {activeFile.path} · {activeFile.category} · {activeFile.content.split('\n').length} lines
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#162033] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy File</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-5 overflow-auto text-xs leading-relaxed font-mono text-slate-200 flex-1">
                <code>{activeFile.content}</code>
              </pre>
            </>
          ) : (
            <div className="p-8 text-center text-sm text-slate-400">
              Select a file from the left tree to inspect its source code.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
