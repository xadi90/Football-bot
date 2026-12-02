export interface AndroidSourceFile {
  path: string;
  name: string;
  category: 'Gradle & Manifest' | 'Kotlin Core' | 'Computer Vision' | 'Jetpack Compose UI' | 'Android Resources';
  language: 'kotlin' | 'xml' | 'toml' | 'properties';
  content: string;
}

const rawModules = import.meta.glob('/android-app/**/*', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function classifyFile(path: string): Pick<AndroidSourceFile, 'category' | 'language'> {
  if (path.endsWith('.xml')) {
    return {
      category: path.includes('AndroidManifest') ? 'Gradle & Manifest' : 'Android Resources',
      language: 'xml',
    };
  }
  if (path.endsWith('.toml')) {
    return { category: 'Gradle & Manifest', language: 'toml' };
  }
  if (path.endsWith('.properties') || path.endsWith('.pro')) {
    return { category: 'Gradle & Manifest', language: 'properties' };
  }
  if (path.endsWith('.gradle.kts')) {
    return { category: 'Gradle & Manifest', language: 'kotlin' };
  }
  if (path.includes('/vision/')) {
    return { category: 'Computer Vision', language: 'kotlin' };
  }
  if (path.includes('/ui/')) {
    return { category: 'Jetpack Compose UI', language: 'kotlin' };
  }
  return { category: 'Kotlin Core', language: 'kotlin' };
}

export const ANDROID_PROJECT_FILES: AndroidSourceFile[] = Object.entries(rawModules)
  .map(([fullPath, content]) => {
    const cleanPath = fullPath.replace(/^\/android-app\//, '');
    const parts = cleanPath.split('/');
    const { category, language } = classifyFile(cleanPath);
    return {
      path: cleanPath,
      name: parts[parts.length - 1],
      category,
      language,
      content,
    };
  })
  .sort((a, b) => a.path.localeCompare(b.path));
