import { Go } from '../nav';

export function NotFound() {
  return (
    <div className="sk-page">
      <div className="sk-panel sk-empty">
        <strong>No page here</strong>
        <Go to="/">Back to the start</Go> or <Go to="/demo">watch the stress test</Go>.
      </div>
    </div>
  );
}
