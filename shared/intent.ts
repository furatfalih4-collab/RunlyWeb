// Classify explicit creation requests locally. A question about a tool should stay in chat.
export function detectMode(prompt: string, hasFiles = false): 'image' | 'video' | 'chat' | 'agent' {
  const text = prompt
    .trim()
    .toLowerCase()
    .replace(/^(?:please |(?:can|could|would) you |i (?:want|need|would like) (?:you to )?)+/, '');
  if (
    /^(?:how|why|what|which|compare|explain|describe|brainstorm|plan|help me understand|should|is|do|don't|do not)\b/.test(
      text,
    )
  )
    return 'chat';
  if (/^(?:draw|paint|illustrate|sketch|photograph)\b/.test(text)) return 'image';
  if (/^(?:animate|film)\b/.test(text)) return 'video';
  const request = text.replace(
    /^(?:build|make|create|generate|design|render|code|develop|produce|write|draft|record)(?: me)?\s+/,
    '',
  );
  const target = request.match(
    /^(?:[\w-]+\s+){0,7}?(website|web site|site|app|webapp|application|landing page|page|portfolio|store|dashboard|component|form|game|blog|gallery|html|css|script|prompt|ideas?|tutorial|outline|caption|logo|icon|poster|images?|photo(?:graph)?|picture|illustration|portrait|wallpaper|videos?|movie|clip|footage|short film)\b/,
  )?.[1];
  if (
    (target && /^(?:ideas?|prompt|tutorial|script|outline|caption)$/.test(target)) ||
    /^(?:[\w-]+\s+){0,5}(?:video|image|photo) (?:script|prompt|ideas?|caption|outline)\b/.test(
      request,
    )
  )
    return 'chat';
  if (
    target &&
    /^(?:logo|icon|poster|images?|photo(?:graph)?|picture|illustration|portrait|wallpaper|videos?|movie|clip|footage|short film)$/.test(
      target,
    )
  ) {
    if (
      /^(?:[\w-]+\s+){0,5}(?:video|image|photo) (?:editor|gallery|sharing|app|site|website|player|generator)\b/.test(
        request,
      )
    )
      return 'agent';
    if (request === text && !/^(?:an? )?(?:image|video|photo|picture|logo) (?:of|for)\b/.test(text))
      return 'chat';
    return /^(?:videos?|movie|clip|footage|short film)$/.test(target) ? 'video' : 'image';
  }
  if (
    target ||
    /^(?:build|implement|debug|refactor|code)\b/.test(text) ||
    (hasFiles &&
      /^(?:change|add|update|fix|remove|replace|edit|make|move|redesign|style)\b/.test(text))
  )
    return 'agent';
  return 'chat';
}
