import { type FetchResponse, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import { useMemo } from 'react';
import useSWR from 'swr';

import { type TreeNode } from '../filter/filter-types';
import { assessValue } from '../loadPatientTestData/helpers';

export function computeTrendlineData(treeNode: TreeNode): Array<TreeNode> {
  const tests: Array<TreeNode> = [];
  if (!treeNode) {
    return tests;
  }
  treeNode?.subSets.forEach((subNode) => {
    if (subNode?.obs) {
      const TreeNode = subNode;
      const assess = assessValue(TreeNode);
      tests.push({
        ...TreeNode,
        range: TreeNode.hiNormal && TreeNode.lowNormal ? `${TreeNode.lowNormal} - ${TreeNode.hiNormal}` : '',
        obs: TreeNode.obs.map((ob) => {
          const observation = ob as typeof ob & Pick<TreeNode, 'lowNormal' | 'hiNormal' | 'lowCritical' | 'hiCritical'>;

          return {
            ...ob,
            interpretation: assess(ob.value),
            lowNormal: observation.lowNormal ?? TreeNode.lowNormal,
            hiNormal: observation.hiNormal ?? TreeNode.hiNormal,
            lowCritical: observation.lowCritical ?? TreeNode.lowCritical,
            hiCritical: observation.hiCritical ?? TreeNode.hiCritical,
          };
        }),
      });
    } else if (subNode?.subSets) {
      const subTreesTests = computeTrendlineData(subNode); // recursion
      tests.push(...subTreesTests);
    }
  });
  return tests;
}

export function useObstreeData(
  patientUuid: string,
  conceptUuid: string,
): {
  isLoading: boolean;
  trendlineData: TreeNode;
  isValidating: boolean;
  error?: Error;
} {
  const { data, error, isLoading, isValidating } = useSWR<FetchResponse<TreeNode>, Error>(
    `${restBaseUrl}/obstree?patient=${patientUuid}&concept=${conceptUuid}`,
    openmrsFetch,
  );
  const returnValue = useMemo(
    () => ({
      isLoading,
      trendlineData:
        computeTrendlineData(data?.data)?.[0] ??
        ({
          obs: [],
          display: '',
          hiNormal: 0,
          lowNormal: 0,
          units: '',
          range: '',
        } as TreeNode),
      isValidating,
      error,
    }),
    [data?.data, error, isLoading, isValidating],
  );

  return returnValue;
}
