export function YouTube({id, title = 'YouTube video'}: {id: string; title?: string}) {
  return <><div className="player"><iframe src={`https://www.youtube-nocookie.com/embed/${id}?playsinline=1`} title={title} loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/></div>
    <a className="link small" href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noopener noreferrer">Watch on YouTube ↗</a></>
}
