import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faSpinner } from "@fortawesome/free-solid-svg-icons";
import website_name from "@/src/config/website";
import MovieSpotlight from "../components/MovieSpotlight";
import MovieRow from "../components/MovieRow";
import {
  getTrending,
  getSpotlight,
  getPopularMovies,
  getNowPlaying,
  getPopularTV,
  getTopRatedMovies,
  getTopRatedTV,
} from "../utils/tmdb";

export default function MoviesHome() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    spotlight: [],
    trending: [],
    popularMovies: [],
    nowPlaying: [],
    popularTV: [],
    topMovies: [],
    topTV: [],
  });

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      // allSettled: every row loads independently. A single failed / slow
      // TMDB request (common on mobile networks) can no longer block the whole
      // page in an infinite loading spinner — we render whatever resolved.
      const results = await Promise.allSettled([
        getSpotlight(8),
        getTrending("week"),
        getPopularMovies(),
        getNowPlaying(),
        getPopularTV(),
        getTopRatedMovies(),
        getTopRatedTV(),
      ]);
      if (!alive) return;
      const val = (i) => (results[i].status === "fulfilled" ? results[i].value : []);
      setData({
        spotlight: val(0),
        trending: val(1),
        popularMovies: val(2),
        nowPlaying: val(3),
        popularTV: val(4),
        topMovies: val(5),
        topTV: val(6),
      });
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="w-full min-h-screen bg-[#0a0a0f] flex items-center justify-center">
        <FontAwesomeIcon icon={faSpinner} className="text-4xl text-[#a855f7] animate-spin" />
      </div>
    );
  }

  // If literally everything failed (e.g. TMDB unreachable on this network),
  // show a friendly retry instead of a blank screen.
  const hasAnyData =
    data.spotlight.length ||
    data.trending.length ||
    data.popularMovies.length ||
    data.popularTV.length;
  if (!hasAnyData) {
    return (
      <div className="w-full min-h-screen bg-[#0a0a0f] text-white flex flex-col items-center justify-center px-6 text-center gap-y-4">
        <p className="text-lg font-semibold">Couldn&apos;t load Movies &amp; TV right now.</p>
        <p className="text-sm text-[#ffffff99] max-w-md">
          This is usually a temporary network hiccup. Please check your connection and try again.
        </p>
        <button
          onClick={() => window.location.reload()}
          className="bg-[#a855f7] hover:bg-[#9333ea] text-white font-semibold py-2.5 px-6 rounded-full transition-all"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen bg-[#0a0a0f] text-white">
      <Helmet>
        <title>{`Movies & TV - ${website_name}`}</title>
      </Helmet>

      <MovieSpotlight items={data.spotlight} />

      <div className="max-w-[1600px] mx-auto px-6 py-8 max-[575px]:px-3 flex flex-col gap-y-12">
        <MovieRow label="Trending Now" data={data.trending} viewAllPath="/movies/trending" />
        <MovieRow label="Popular Movies" data={data.popularMovies} viewAllPath="/movies/category/popular-movies" />
        <MovieRow label="Now Playing" data={data.nowPlaying} viewAllPath="/movies/category/now-playing" />
        <MovieRow label="Popular TV Shows" data={data.popularTV} viewAllPath="/movies/category/popular-tv" />
        <MovieRow label="Top Rated Movies" data={data.topMovies} viewAllPath="/movies/category/top-movies" />
        <MovieRow label="Top Rated TV Shows" data={data.topTV} viewAllPath="/movies/category/top-tv" />
      </div>
    </div>
  );
}
