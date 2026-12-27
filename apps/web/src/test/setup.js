import '@testing-library/jest-dom';
import { configure } from '@testing-library/react';

// Lazy routes can take longer than the default second to import on a busy machine.
configure({ asyncUtilTimeout: 4000 });
