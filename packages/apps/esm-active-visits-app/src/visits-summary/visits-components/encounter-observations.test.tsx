import { render, screen } from '@testing-library/react';
import React from 'react';

import { type Observation } from '../../types';

import EncounterObservations from './encounter-observations.component';

void React;

describe('EncounterObservations', () => {
  test('renders skeleton text while loading', () => {
    render(<EncounterObservations observations={null} />);

    expect(screen.queryByText('Temperature')).not.toBeInTheDocument();
  });

  test('renders "No observations found" message when observations list is empty', () => {
    const emptyObservations = [];
    render(<EncounterObservations observations={emptyObservations} />);

    expect(screen.getByText('No observations found')).toBeInTheDocument();
  });

  test('renders observations list correctly', () => {
    const observations = [
      { display: 'Temperature: 98.6°F', uuid: 'temperature-observation' },
      { display: 'Blood Pressure: 120/80 mmHg', uuid: 'blood-pressure-observation' },
      { display: 'Heart Rate: 72 bpm', uuid: 'heart-rate-observation' },
    ] as Array<Observation>;
    render(<EncounterObservations observations={observations} />);

    expect(screen.getByText('Temperature:')).toBeInTheDocument();
    expect(screen.getByText('98.6°F')).toBeInTheDocument();

    expect(screen.getByText('Blood Pressure:')).toBeInTheDocument();
    expect(screen.getByText('120/80 mmHg')).toBeInTheDocument();

    expect(screen.getByText('Heart Rate:')).toBeInTheDocument();
    expect(screen.getByText('72 bpm')).toBeInTheDocument();
  });

  test('shows the answers of a group one by one and keeps the times of the notes', () => {
    render(
      <EncounterObservations
        observations={[
          { uuid: 'note', display: 'Note: Control at 10:30', value: 'Control at 10:30' },
          {
            uuid: 'vitals',
            concept: { display: 'Vital signs' },
            display: 'Vital signs: 37.1, 72',
            groupMembers: [
              { uuid: 'temperature', display: 'Temperature: 37.1', value: 37.1 },
              { uuid: 'pulse', display: 'Pulse: 72', value: 72 },
            ],
          },
        ]}
      />,
    );

    expect(screen.getByText('Control at 10:30')).toBeInTheDocument();
    expect(screen.getByText('Vital signs')).toBeInTheDocument();
    expect(screen.getByText('37.1')).toBeInTheDocument();
    expect(screen.getByText('72')).toBeInTheDocument();
  });

  test('preserves each observation when their order changes', () => {
    const observations = [
      { display: 'Temperature: 98.6°F', uuid: 'temperature-observation' },
      { display: 'Temperature: 99.1°F', uuid: 'second-temperature-observation' },
    ] as Array<Observation>;
    const { rerender } = render(<EncounterObservations observations={observations} />);
    const firstReading = screen.getByText('98.6°F');

    rerender(<EncounterObservations observations={[...observations].reverse()} />);

    expect(screen.getByText('98.6°F')).toBe(firstReading);
  });
});
