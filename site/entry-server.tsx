import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { App, privatePaths, publicPages } from './routes';

export { missingDetails } from './legal';
export { privatePaths, publicPages };
export function render(path: string) {
  return renderToString(
    <StaticRouter location={path}>
      <App />
    </StaticRouter>,
  );
}
