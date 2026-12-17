import React, { useMemo } from 'react';
import { JsxAST, parse, SvgAst, SvgXml } from 'react-native-svg';
import { SVG_DRAWABLES, SvgDrawableName } from '../assets/svgDrawables';

interface SvgDrawableProps {
  name: SvgDrawableName;
  width: number;
  height?: number;
  tintColor?: string;
}

const AST_CACHE = new Map<string, JsxAST | null>();

function getParsedSvgAst(name: SvgDrawableName, tintColor?: string): JsxAST | null | undefined {
  const key = tintColor ? `${name}::${tintColor}` : name;
  if (AST_CACHE.has(key)) return AST_CACHE.get(key);
  const raw = SVG_DRAWABLES[name];
  if (!raw) return undefined;
  const xml = tintColor
    ? raw.replace(/(fill|stroke)="(?!none)#[0-9a-fA-F]{3,8}"/g, `$1="${tintColor}"`)
    : raw;
  if (typeof parse === 'function') {
    try {
      const ast = parse(xml);
      AST_CACHE.set(key, ast);
      return ast;
    } catch {
      // Fallback to SvgXml if parse fails
    }
  }
  return undefined;
}

export const SvgDrawable: React.FC<SvgDrawableProps> = React.memo(
  ({ name, width, height = width, tintColor }) => {
    const ast = useMemo(() => getParsedSvgAst(name, tintColor), [name, tintColor]);
    const override = useMemo(() => ({ width, height }), [width, height]);

    if (ast && SvgAst) {
      return <SvgAst ast={ast} override={override} />;
    }
    const raw = SVG_DRAWABLES[name];
    if (!raw) return null;
    const xml = tintColor
      ? raw.replace(/(fill|stroke)="(?!none)#[0-9a-fA-F]{3,8}"/g, `$1="${tintColor}"`)
      : raw;
    return <SvgXml xml={xml} width={width} height={height} />;
  },
);
