import { connect } from 'datocms-plugin-sdk';
import Canvas from 'datocms-react-ui/Canvas';
import Spinner from 'datocms-react-ui/Spinner';
import { lazy, Suspense } from 'react';
import { render } from './utils/render';
import 'datocms-react-ui/styles.css';
import './graph/modelColors.css';

const LazyGraphPage = lazy(() => import('./entrypoints/GraphPage'));
const LazyConfigScreen = lazy(() => import('./entrypoints/ConfigScreen'));
const LazyHelpModal = lazy(() => import('./entrypoints/HelpModal'));

connect({
  mainNavigationTabs() {
    return [
      {
        label: 'Grafo',
        icon: 'network',
        placement: ['after', 'configuration'],
        pointsTo: { pageId: 'graph' },
      },
    ];
  },
  renderConfigScreen(ctx) {
    // The fallback needs its own Canvas: react-ui components read their texts from it.
    render(
      <Suspense
        fallback={
          <Canvas ctx={ctx}>
            <Spinner />
          </Canvas>
        }
      >
        <LazyConfigScreen ctx={ctx} />
      </Suspense>,
    );
  },
  renderPage(pageId, ctx) {
    switch (pageId) {
      case 'graph':
        render(
          <Suspense
            fallback={
              <Canvas ctx={ctx} noAutoResizer>
                <Spinner />
              </Canvas>
            }
          >
            <LazyGraphPage ctx={ctx} />
          </Suspense>,
        );
        break;
    }
  },
  renderModal(modalId, ctx) {
    switch (modalId) {
      case 'help':
        render(
          <Suspense
            fallback={
              <Canvas ctx={ctx}>
                <Spinner />
              </Canvas>
            }
          >
            <LazyHelpModal ctx={ctx} />
          </Suspense>,
        );
        break;
    }
  },
});
