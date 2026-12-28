import * as React from "react";
import {
  graphql,
  useMutation,
  usePreloadedQuery,
  type PreloadedQuery,
} from "react-relay";
import { toast } from "sonner";
import { fitAspect, type Rect } from "../map-engine/display-view";
import type { MapControlInterface } from "../map-engine/map-control";
import type { tableDisplay_DisplaysQuery } from "./__generated__/tableDisplay_DisplaysQuery.graphql";
import type { tableDisplay_MapUpdateDisplayViewMutation } from "./__generated__/tableDisplay_MapUpdateDisplayViewMutation.graphql";

export const DisplaysQuery = graphql`
  query tableDisplay_DisplaysQuery @live {
    displays {
      id
      width
      height
    }
  }
`;

const MapUpdateDisplayViewMutation = graphql`
  mutation tableDisplay_MapUpdateDisplayViewMutation(
    $input: MapUpdateDisplayViewInput!
  ) {
    mapUpdateDisplayView(input: $input) {
      updatedMap {
        id
        displayView {
          x
          y
          width
          height
        }
      }
    }
  }
`;

/**
 * The table displays: sending the DM's view to them, and outlining what each
 * shows. Displays only show the live map, so both only apply to it.
 */
export const useTableDisplays = (params: {
  displaysQueryReference: PreloadedQuery<tableDisplay_DisplaysQuery>;
  mapId: string;
  isLive: boolean;
  displayView: Rect | null;
  controlRef: React.RefObject<MapControlInterface | null>;
}) => {
  const { displays } = usePreloadedQuery<tableDisplay_DisplaysQuery>(
    DisplaysQuery,
    params.displaysQueryReference,
  );
  const [updateDisplayView] =
    useMutation<tableDisplay_MapUpdateDisplayViewMutation>(
      MapUpdateDisplayViewMutation,
    );

  const { mapId, isLive, displayView, controlRef } = params;

  const outlines = React.useMemo(() => {
    if (!isLive || !displayView) {
      return [];
    }
    const aspectRatios = new Set(
      displays.map((display) => display.width / display.height),
    );
    return Array.from(aspectRatios, (aspectRatio) =>
      fitAspect(displayView, aspectRatio),
    );
  }, [isLive, displayView, displays]);

  const showViewOnDisplays = React.useCallback(() => {
    const view = controlRef.current?.getVisibleArea();
    if (!isLive || !view || view.width <= 0 || view.height <= 0) {
      return;
    }
    updateDisplayView({ variables: { input: { mapId, ...view } } });
    if (displays.length === 0) {
      toast.info(
        "No display is connected. Open /display on the table's screen.",
      );
    }
  }, [controlRef, isLive, mapId, updateDisplayView, displays.length]);

  return { outlines, showViewOnDisplays };
};
