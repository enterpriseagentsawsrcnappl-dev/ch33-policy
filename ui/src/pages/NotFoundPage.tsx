import { Link } from 'react-router-dom';
import { Icon } from '../components/icons';

export function NotFoundPage() {
  return (
    <section className="empty-state">
      <Icon name="about" size={36} />
      <h1>Page not found</h1>
      <p>This route is not in the left menu.</p>
      <Link to="/" className="btn btn-primary">Back to the overview</Link>
    </section>
  );
}
