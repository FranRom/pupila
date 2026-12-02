import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { Job } from '../types.ts';
import { SwipeCard } from './SwipeCard.tsx';

const job: Job = {
  id: 'test-listing',
  source: 'cerulean',
  title: 'Watchmaker',
  company: 'Example house',
  url: 'https://ceruleanjobs.com/jobs/test-listing/',
  location: null,
  remote: false,
  tags: [],
  salary: null,
  salaryMin: null,
  salaryMax: null,
  salaryCurrency: null,
  postedAt: null,
  fetchedAt: '2026-05-01T00:00:00Z',
  fitScore: 80,
  categories: [],
};

it('opens the Cerulean listing from its credit without triggering a swipe', () => {
  const onSwipe = vi.fn();
  render(<SwipeCard job={job} body="" onSwipe={onSwipe} />);
  const credit = screen.getByRole('link', { name: 'Cerulean' });
  expect(credit).toHaveAttribute('href', job.url);
  expect(credit).toHaveAttribute('target', '_blank');
  credit.focus();
  expect(credit).toHaveFocus();
  fireEvent.keyDown(credit, { key: 'Enter' });
  fireEvent.pointerDown(credit, { pointerId: 1, clientX: 10 });
  fireEvent.pointerUp(credit, { pointerId: 1, clientX: 150 });
  fireEvent.click(credit);
  expect(onSwipe).not.toHaveBeenCalled();

  const title = screen.getByRole('heading', { name: job.title });
  fireEvent.pointerDown(title, { pointerId: 2, clientX: 10 });
  fireEvent.pointerUp(title, { pointerId: 2, clientX: 150 });
  expect(onSwipe).toHaveBeenCalledWith('apply');
});
